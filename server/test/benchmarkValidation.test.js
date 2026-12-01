const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let parseResume;
let parseCalls = 0;
let embeddingCalls = 0;
let configWrites = 0;
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (parent?.filename.endsWith('jobConfigController.js')) {
        if (request === '../models/JobConfig') {
            const JobConfigModel = function (data) {
                Object.assign(this, data);
                this.save = async () => { configWrites++; };
            };
            JobConfigModel.updateMany = async () => { configWrites++; };
            return JobConfigModel;
        }
        if (request === '../utils/resumeParser') {
            return { extractTextFromPDF: async buffer => buffer.toString() };
        }
        if (request === '../services/geminiService') {
            return {
                parseResumeWithGemini: async text => {
                    parseCalls++;
                    return parseResume(text);
                },
                getSkillsWithEmbeddings: async () => {
                    embeddingCalls++;
                    return [];
                }
            };
        }
        if (request === '../services/predictionRecalculation') {
            return {
                acquireRecalculationLock: () => () => {},
                recalculateCandidatesForConfig: async () => ({
                    totalCandidates: 0,
                    updatedCount: 0,
                    failedCandidateIds: [],
                    updatedCandidates: [],
                    errorMessage: null
                }),
                hasRecalculationFailures: () => false,
                hasNoEligibleCandidates: () => true,
                createNoEligibleCandidatesNotice: context => ({
                    code: 'NO_ELIGIBLE_CANDIDATES',
                    message: `${context}, but no eligible candidates were available for recalculation.`
                }),
                addRecalculationNotice: (document, notice) => ({
                    ...document,
                    recalculation: notice
                })
            };
        }
    }
    return originalLoad.call(this, request, parent, isMain);
};
const controller = require('../controllers/jobConfigController');
Module._load = originalLoad;

const createResponse = () => ({
    statusCode: 200,
    body: undefined,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

const createValidConfigData = () => ({
    jobTitle: 'Software Engineer',
    minExperience: 0,
    targetDegree: 'None',
    targetField: '',
    experienceWeight: 40,
    skillsWeight: 40,
    educationWeight: 20,
    manualSkills: [{ tag: 'React' }]
});

const createPdfFile = (originalname, content = 'professional resume text '.repeat(5)) => ({
    originalname,
    buffer: Buffer.from(`%PDF-1.7\n${content}`)
});

const validResumeParse = () => ({
    is_resume: true,
    skills: [{ tag: 'React', category: 'Framework' }],
    years_experience: 3,
    education_degree: 'Bachelors',
    education_field: 'Computer Science'
});

test('rejects invalid benchmark documents without returning partial statistics', async () => {
    parseCalls = 0;
    parseResume = text => text.includes('identity')
        ? { is_resume: false, skills: [], years_experience: 0 }
        : validResumeParse();
    const res = createResponse();

    await controller.parseBenchmarks({
        user: { id: 'mock-user' },
        files: [
            createPdfFile('valid-resume.pdf'),
            createPdfFile('identity.pdf', 'identity document text '.repeat(5))
        ]
    }, res);

    assert.equal(parseCalls, 2);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /could not be verified as professional resumes/);
    assert.equal(res.body.avgYearsExperience, undefined);
});

test('uses only parsed benchmark values and preserves zero experience', async () => {
    parseResume = () => ({
        is_resume: true,
        skills: [{ tag: 'React', category: 'Framework' }],
        years_experience: 0,
        education_degree: 'None',
        education_field: ''
    });
    const res = createResponse();

    await controller.parseBenchmarks({
        user: { id: 'mock-user' },
        files: [createPdfFile('resume.pdf', 'professional resume text '.repeat(4))]
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.avgYearsExperience, 0);
    assert.equal(res.body.educationDegreeTarget, 'None');
    assert.deepEqual(res.body.skills.map(skill => skill.tag), ['react']);
});

test('does not substitute benchmark data when no files are provided', async () => {
    const res = createResponse();
    await controller.parseBenchmarks({ user: { id: 'mock-user' }, files: [] }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.avgYearsExperience, undefined);
});

test('surfaces Gemini parsing failures rather than presenting them as valid statistics', async () => {
    parseResume = () => {
        throw new Error('Failed to parse resume with AI: malformed response');
    };
    const res = createResponse();

    const originalConsoleError = console.error;
    console.error = () => {};
    try {
        await controller.parseBenchmarks({
            user: { id: 'mock-user' },
            files: [createPdfFile('resume.pdf', 'mock resume text '.repeat(5))]
        }, res);
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(res.statusCode, 500);
    assert.match(res.body.error, /Failed to parse resume with AI/);
    assert.equal(res.body.avgYearsExperience, undefined);
});

test('rejects a job configuration with no criteria before embeddings or config writes', async () => {
    embeddingCalls = 0;
    configWrites = 0;
    const res = createResponse();

    await controller.createJobConfig({
        user: { id: 'mock-user' },
        body: {
            jobTitle: 'Software Engineer',
            minExperience: 0,
            targetDegree: 'None',
            targetField: '',
            experienceWeight: 40,
            skillsWeight: 40,
            educationWeight: 20,
            manualSkills: []
        }
    }, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /Configure at least one weighted/);
    assert.equal(embeddingCalls, 0);
    assert.equal(configWrites, 0);
});

test('rejects non-PDF benchmark uploads before creating a job configuration', async () => {
    parseCalls = 0;
    embeddingCalls = 0;
    configWrites = 0;
    parseResume = validResumeParse;
    const res = createResponse();

    await controller.createJobConfig({
        user: { id: 'mock-user' },
        body: createValidConfigData(),
        files: [{ ...createPdfFile('resume.txt'), mimetype: 'text/plain' }]
    }, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /valid PDFs/);
    assert.equal(parseCalls, 0);
    assert.equal(embeddingCalls, 0);
    assert.equal(configWrites, 0);
});

test('rejects an empty benchmark PDF before creating a job configuration', async () => {
    parseCalls = 0;
    embeddingCalls = 0;
    configWrites = 0;
    parseResume = validResumeParse;
    const res = createResponse();

    await controller.createJobConfig({
        user: { id: 'mock-user' },
        body: createValidConfigData(),
        files: [{ originalname: 'empty.pdf', buffer: Buffer.alloc(0) }]
    }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(parseCalls, 0);
    assert.equal(embeddingCalls, 0);
    assert.equal(configWrites, 0);
});

test('rejects an invalid benchmark resume without updating or saving job config', async () => {
    parseCalls = 0;
    embeddingCalls = 0;
    configWrites = 0;
    parseResume = text => text.includes('identity')
        ? { is_resume: false, skills: [], years_experience: 0 }
        : validResumeParse();
    const res = createResponse();

    await controller.createJobConfig({
        user: { id: 'mock-user' },
        body: createValidConfigData(),
        files: [
            createPdfFile('resume.pdf'),
            createPdfFile('identity.pdf', 'identity document text '.repeat(5))
        ]
    }, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /professional resumes/);
    assert.equal(parseCalls, 2);
    assert.equal(embeddingCalls, 0);
    assert.equal(configWrites, 0);
});

test('accepts valid benchmark PDFs and saves the job configuration', async () => {
    parseCalls = 0;
    embeddingCalls = 0;
    configWrites = 0;
    parseResume = validResumeParse;
    const res = createResponse();

    await controller.createJobConfig({
        user: { id: 'mock-user' },
        body: createValidConfigData(),
        files: [createPdfFile('resume.pdf')]
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(parseCalls, 1);
    assert.equal(embeddingCalls, 1);
    assert.equal(configWrites, 2);
});

test('creates a job configuration when no benchmark files are supplied', async () => {
    parseCalls = 0;
    embeddingCalls = 0;
    configWrites = 0;
    const res = createResponse();

    await controller.createJobConfig({
        user: { id: 'mock-user' },
        body: createValidConfigData(),
        files: []
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(parseCalls, 0);
    assert.equal(embeddingCalls, 1);
    assert.equal(configWrites, 2);
});
