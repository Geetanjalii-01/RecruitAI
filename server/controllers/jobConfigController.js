const JobConfig = require('../models/JobConfig');
const { extractTextFromPDF }    = require('../utils/resumeParser');
const { parseResumeWithGemini, getSkillsWithEmbeddings } = require('../services/geminiService');
const { isValidResumeParse, resumeValidationError } = require('../utils/resumeValidation');
const { validateScoringConfig } = require('../services/scoringValidation');
const {
    acquireRecalculationLock,
    recalculateCandidatesForConfig,
    hasRecalculationFailures,
    hasNoEligibleCandidates,
    createNoEligibleCandidatesNotice,
    addRecalculationNotice,
    createRecalculationFailurePayload
} = require('../services/predictionRecalculation');

const parseNumberInput = (value, defaultValue) => {
    if (value === undefined) return defaultValue;
    if (value === null || (typeof value === 'string' && value.trim() === '')) return NaN;
    return Number(value);
};

const getImportanceWeight = (importance) => {
    switch (importance) {
        case 'Must-have':    return 100;
        case 'Important':    return 50;
        case 'Nice-to-have': return 20;
        default:             return 50;
    }
};

const INVALID_BENCHMARK_FILES = 'INVALID_BENCHMARK_FILES';
const invalidBenchmarkFilesMessage =
    `One or more selected files could not be verified as professional resumes or valid PDFs. ${resumeValidationError}`;

const isPdfFile = (file) =>
    file &&
    typeof file.originalname === 'string' &&
    /\.pdf$/i.test(file.originalname) &&
    Buffer.isBuffer(file.buffer) &&
    file.buffer.length >= 5 &&
    file.buffer.subarray(0, 1024).toString('latin1').includes('%PDF-');

const createInvalidBenchmarkFilesError = () => {
    const error = new Error(invalidBenchmarkFilesMessage);
    error.code = INVALID_BENCHMARK_FILES;
    return error;
};

const validateBenchmarkFiles = async (files, userId) => {
    const parsedResumes = [];

    for (const file of files) {
        if (!isPdfFile(file)) {
            throw createInvalidBenchmarkFilesError();
        }

        try {
            const text = await extractTextFromPDF(file.buffer);
            const parsed = !text || text.length < 50
                ? await parseResumeWithGemini(file.buffer, true, userId)
                : await parseResumeWithGemini(text, false, userId);

            if (!isValidResumeParse(parsed)) {
                throw createInvalidBenchmarkFilesError();
            }
            parsedResumes.push(parsed);
        } catch (error) {
            if (error.code === INVALID_BENCHMARK_FILES) throw error;
            if (
                error.code === 'GEMINI_API_KEY_MISSING' ||
                error.message?.startsWith('Failed to parse resume with AI:')
            ) {
                throw error;
            }
            console.error('Failed to parse benchmark resume:', error.message);
            throw createInvalidBenchmarkFilesError();
        }
    }

    return parsedResumes;
};

exports.createJobConfig = async (req, res) => {
    let releaseRecalculationLock;
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        releaseRecalculationLock = acquireRecalculationLock(req.user.id);
        if (!releaseRecalculationLock) {
            return res.status(409).json({
                code: 'RECALCULATION_IN_PROGRESS',
                error: 'A scoring update and candidate recalculation is already in progress.'
            });
        }

        if (req.files && req.files.length > 0) {
            try {
                await validateBenchmarkFiles(req.files, req.user.id);
            } catch (error) {
                if (error.code === INVALID_BENCHMARK_FILES) {
                    return res.status(400).json({ error: error.message });
                }
                throw error;
            }
        }

        let configData = {};
        try {
            if (req.body.config) {
                configData = typeof req.body.config === 'string' ? JSON.parse(req.body.config) : req.body.config;
            } else {
                configData = req.body;
            }
        } catch (e) {
            throw new Error("Invalid JSON in config data");
        }

        const experienceWeight = parseNumberInput(configData.experienceWeight, 40);
        const skillsWeight     = parseNumberInput(configData.skillsWeight, 40);
        const educationWeight  = parseNumberInput(configData.educationWeight, 20);

        const manualSkills = configData.manualSkills || [];
        if (!Array.isArray(manualSkills)) {
            return res.status(400).json({ error: 'Job skill criteria must be a list.' });
        }
        if (manualSkills.some(skill => !skill || typeof skill !== 'object')) {
            return res.status(400).json({ error: 'Each job skill criterion must be an object.' });
        }
        const finalSkillsList = manualSkills.map(s => ({
            tag:        s && typeof s.tag === 'string' ? s.tag.toLowerCase().trim() : '',
            category:   s.category   || 'Tool',
            importance: s.importance || 'Important',
            weight:     s.weight !== undefined ? parseNumberInput(s.weight) : getImportanceWeight(s.importance),
            source:     s.source     || 'manual',
            sampleSize: s.sampleSize || 0
        }));

        const minExperience = parseNumberInput(configData.minExperience, 0);
        const targetDegree = configData.targetDegree || 'None';
        const targetField = configData.targetField || '';
        const goldStandardBenchmark = configData.goldStandardBenchmark;
        try {
            validateScoringConfig({
                experienceWeight,
                skillsWeight,
                educationWeight,
                minExperience,
                targetDegree,
                targetField,
                skillsList: finalSkillsList,
                goldStandardBenchmark
            });
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }

        try {
            const tagsToEmbed = finalSkillsList.map(s => s.tag);
            const embeddedList = await getSkillsWithEmbeddings(tagsToEmbed, req.user.id);
            finalSkillsList.forEach(s => {
                const match = embeddedList.find(e => e.tag === s.tag);
                if (match) s.embedding = match.embedding;
            });
        } catch (err) {
            console.error("Failed to generate job config skill embeddings:", err);
            if (err.code === 'GEMINI_API_KEY_MISSING') throw err;
        }

        const newConfig = new JobConfig({
            userId:          req.user.id,
            jobTitle:        configData.jobTitle,
            minExperience,
            targetDegree,
            targetField,
            experienceWeight,
            skillsWeight,
            educationWeight,
            skillsList:      finalSkillsList,
            goldStandardBenchmark,
            isActive: true
        });

        await JobConfig.updateMany({ userId: req.user.id }, { isActive: false });
        await newConfig.save();

        const recalculation = await recalculateCandidatesForConfig(newConfig, req.user.id);
        if (hasRecalculationFailures(recalculation)) {
            return res.status(500).json(
                createRecalculationFailurePayload('Job configuration', recalculation)
            );
        }

        if (hasNoEligibleCandidates(recalculation)) {
            return res.status(201).json(addRecalculationNotice(
                newConfig,
                createNoEligibleCandidatesNotice('Job configuration saved')
            ));
        }

        res.status(201).json(newConfig);

    } catch (error) {
        console.error('Job config creation error:', error);
        res.status(500).json({ error: error.message });
    } finally {
        if (releaseRecalculationLock) releaseRecalculationLock();
    }
};

exports.getActiveConfig = async (req, res) => {
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        const config = await JobConfig.findOne({
            isActive: true,
            userId:   req.user.id
        }).sort({ createdAt: -1 });

        res.json(config || null);
    } catch (error) {
        console.error('Error fetching active config:', error);
        res.status(500).json({ error: error.message });
    }
};

exports.updateJobConfig = async (req, res) => {
    let releaseRecalculationLock;
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        releaseRecalculationLock = acquireRecalculationLock(req.user.id);
        if (!releaseRecalculationLock) {
            return res.status(409).json({
                code: 'RECALCULATION_IN_PROGRESS',
                error: 'A scoring update and candidate recalculation is already in progress.'
            });
        }

        const config = await JobConfig.findOne({
            isActive: true,
            userId:   req.user.id
        }).sort({ createdAt: -1 });

        if (!config) {
            return res.status(404).json({ error: 'No active job configuration found' });
        }

        config.versionHistory.push({
            timestamp:        new Date(),
            experienceWeight: config.experienceWeight,
            skillsWeight:     config.skillsWeight,
            educationWeight:  config.educationWeight,
            targetDegree:     config.targetDegree,
            targetField:      config.targetField,
            skillsList:       config.skillsList.map(s => ({
                tag:        s.tag,
                category:   s.category,
                weight:     s.weight,
                importance: s.importance,
                source:     s.source,
                sampleSize: s.sampleSize
            }))
        });

        const { experienceWeight, skillsWeight, educationWeight, targetDegree, targetField, skillsList, minExperience } = req.body;

        if (experienceWeight !== undefined) config.experienceWeight = experienceWeight;
        if (skillsWeight     !== undefined) config.skillsWeight     = skillsWeight;
        if (educationWeight  !== undefined) config.educationWeight  = educationWeight;
        if (targetDegree     !== undefined) config.targetDegree     = targetDegree;
        if (targetField      !== undefined) config.targetField      = targetField;
        if (minExperience    !== undefined) config.minExperience    = minExperience;

        if (skillsList !== undefined) {
            const mappedSkills = skillsList.map(s => ({
                tag:        s.tag.toLowerCase().trim(),
                category:   s.category   || 'Tool',
                importance: s.importance || 'Important',
                weight:     s.weight !== undefined ? s.weight : getImportanceWeight(s.importance),
                source:     s.source     || 'manual',
                sampleSize: s.sampleSize || 0,
                embedding:  s.embedding
            }));

            try {
                const toEmbed = mappedSkills.filter(s => !s.embedding || s.embedding.length === 0);
                if (toEmbed.length > 0) {
                    const tagsToEmbed = toEmbed.map(s => s.tag);
                    const embeddedList = await getSkillsWithEmbeddings(tagsToEmbed, req.user.id);
                    mappedSkills.forEach(s => {
                        const match = embeddedList.find(e => e.tag === s.tag);
                        if (match) s.embedding = match.embedding;
                    });
                }
            } catch (err) {
                console.error("Failed to generate job config update skill embeddings:", err);
                if (err.code === 'GEMINI_API_KEY_MISSING') throw err;
            }

            config.skillsList = mappedSkills;
        }

        try {
            validateScoringConfig(config);
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }

        await config.save();

        const recalculation = await recalculateCandidatesForConfig(config, req.user.id);
        if (hasRecalculationFailures(recalculation)) {
            return res.status(500).json(
                createRecalculationFailurePayload('Scoring weights', recalculation)
            );
        }

        if (hasNoEligibleCandidates(recalculation)) {
            return res.json(addRecalculationNotice(
                config,
                createNoEligibleCandidatesNotice('Scoring model updated')
            ));
        }

        res.json(config);

    } catch (error) {
        console.error('Job config update error:', error);
        res.status(500).json({ error: error.message });
    } finally {
        if (releaseRecalculationLock) releaseRecalculationLock();
    }
};

exports.rollbackJobConfig = async (req, res) => {
    let releaseRecalculationLock;
    try {
        if (!req.user || !req.user.id) {
            return res.status(401).json({ error: 'Unauthorized' });
        }

        releaseRecalculationLock = acquireRecalculationLock(req.user.id);
        if (!releaseRecalculationLock) {
            return res.status(409).json({
                code: 'RECALCULATION_IN_PROGRESS',
                error: 'A scoring update and candidate recalculation is already in progress.'
            });
        }

        const config = await JobConfig.findOne({
            isActive: true,
            userId:   req.user.id
        }).sort({ createdAt: -1 });

        if (!config) {
            return res.status(404).json({ error: 'No active job configuration found' });
        }

        if (!config.versionHistory || config.versionHistory.length === 0) {
            return res.status(400).json({ error: 'No version history available for rollback' });
        }

        const previous = config.versionHistory.pop();

        config.experienceWeight = previous.experienceWeight;
        config.skillsWeight     = previous.skillsWeight;
        if (previous.educationWeight !== undefined) {
            config.educationWeight = previous.educationWeight;
        }
        config.targetDegree     = previous.targetDegree;
        config.targetField      = previous.targetField;
        config.skillsList       = previous.skillsList;

        try {
            validateScoringConfig(config);
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }

        await config.save();

        const recalculation = await recalculateCandidatesForConfig(config, req.user.id);
        if (hasRecalculationFailures(recalculation)) {
            return res.status(500).json(
                createRecalculationFailurePayload('Rollback', recalculation)
            );
        }

        if (hasNoEligibleCandidates(recalculation)) {
            return res.json({
                message: 'Rollback successful',
                config,
                recalculation: createNoEligibleCandidatesNotice('Configuration rolled back')
            });
        }

        res.json({ message: 'Rollback successful', config });

    } catch (error) {
        console.error('Config rollback error:', error);
        res.status(500).json({ error: error.message });
    } finally {
        if (releaseRecalculationLock) releaseRecalculationLock();
    }
};

exports.parseBenchmarks = async (req, res) => {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'Upload at least one valid resume PDF to build benchmark criteria.' });
        }

        let parsedResumes;
        try {
            parsedResumes = await validateBenchmarkFiles(req.files, req.user.id);
        } catch (error) {
            if (error.code === INVALID_BENCHMARK_FILES) {
                return res.status(400).json({ error: error.message });
            }
            throw error;
        }

        let totalExp = 0;
        const fileCount = parsedResumes.length;
        const skillFrequencies = {};
        const skillCategories  = {};
        const degreeCounts     = {};
        const fieldCounts      = {};

        for (const parsed of parsedResumes) {
            const yearsExperience = Number(parsed.years_experience);
            totalExp += Number.isFinite(yearsExperience) && yearsExperience > 0 ? yearsExperience : 0;

            const deg = parsed.education_degree;
            if (['None', 'Associate', 'Bachelors', 'Masters', 'PhD'].includes(deg)) {
                degreeCounts[deg] = (degreeCounts[deg] || 0) + 1;
            }

            if (typeof parsed.education_field === 'string' && parsed.education_field.trim()) {
                const field = parsed.education_field.trim();
                fieldCounts[field] = (fieldCounts[field] || 0) + 1;
            }

            if (parsed.skills && Array.isArray(parsed.skills)) {
                parsed.skills.forEach(skill => {
                    const rawTag = typeof skill === 'string' ? skill : skill?.tag;
                    if (typeof rawTag === 'string' && rawTag.trim()) {
                        const tag = rawTag.toLowerCase().trim();
                        skillFrequencies[tag] = (skillFrequencies[tag] || 0) + 1;
                        skillCategories[tag]  = skill && typeof skill === 'object' && skill.category
                            ? skill.category
                            : 'Tool';
                    }
                });
            }
        }

        if (fileCount === 0) {
            return res.status(400).json({ error: 'No valid resume PDFs were available to build benchmark criteria.' });
        }

        const avgExp = Math.round(totalExp / fileCount);

        let benchmarkDegree = 'None';
        let maxDegreeCount  = 0;
        Object.entries(degreeCounts).forEach(([deg, count]) => {
            if (count > maxDegreeCount) { benchmarkDegree = deg; maxDegreeCount = count; }
        });

        let benchmarkField = '';
        let maxFieldCount  = 0;
        Object.entries(fieldCounts).forEach(([field, count]) => {
            if (count > maxFieldCount) { benchmarkField = field; maxFieldCount = count; }
        });

        const benchmarkSkills = [];
        Object.entries(skillFrequencies).forEach(([tag, freq]) => {
            const pct = (freq / fileCount) * 100;
            if (pct >= 25) {
                benchmarkSkills.push({
                    tag,
                    category:   skillCategories[tag] || 'Tool',
                    importance: pct >= 75 ? 'Must-have' : (pct >= 50 ? 'Important' : 'Nice-to-have'),
                    weight:     Math.round(pct),
                    source:     'benchmark',
                    sampleSize: 0
                });
            }
        });

        res.json({
            avgYearsExperience:    avgExp,
            educationDegreeTarget: benchmarkDegree,
            educationFieldTarget:  benchmarkField,
            skills:                benchmarkSkills
        });

    } catch (error) {
        console.error('Benchmark parse error:', error);
        res.status(500).json({ error: error.message });
    }
};