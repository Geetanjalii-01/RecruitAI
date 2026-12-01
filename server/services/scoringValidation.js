const VALID_DEGREES = ['None', 'Associate', 'Bachelors', 'Masters', 'PhD'];

const createValidationError = (message, code = 'INVALID_SCORING_CONFIG') => {
    const error = new Error(message);
    error.code = code;
    return error;
};

const validateScoringConfig = (config) => {
    if (!config || typeof config !== 'object') {
        throw createValidationError('An active job configuration is required.', 'SCORING_CRITERIA_MISSING');
    }

    const weights = {
        experience: config.experienceWeight,
        skills: config.skillsWeight,
        education: config.educationWeight
    };

    Object.entries(weights).forEach(([name, weight]) => {
        if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
            throw createValidationError(`${name} weight must be a number between 0 and 100.`);
        }
    });

    if (Object.values(weights).every(weight => weight === 0)) {
        throw createValidationError('At least one scoring weight must be greater than zero.');
    }

    const minExperience = config.minExperience === undefined || config.minExperience === null
        ? 0
        : config.minExperience;
    if (!Number.isFinite(minExperience) || minExperience < 0) {
        throw createValidationError('Minimum experience must be a non-negative number.');
    }

    if (
        config.goldStandardBenchmark !== undefined &&
        config.goldStandardBenchmark !== null &&
        (typeof config.goldStandardBenchmark !== 'object' || Array.isArray(config.goldStandardBenchmark))
    ) {
        throw createValidationError('Benchmark criteria must be an object.');
    }

    const benchmarkExperience = config.goldStandardBenchmark?.avgYearsExperience;
    if (
        benchmarkExperience !== undefined &&
        benchmarkExperience !== null &&
        (!Number.isFinite(benchmarkExperience) || benchmarkExperience < 0)
    ) {
        throw createValidationError('Benchmark experience must be a non-negative number.');
    }

    const skillsList = config.skillsList === undefined || config.skillsList === null
        ? []
        : config.skillsList;
    if (!Array.isArray(skillsList)) {
        throw createValidationError('Job skill criteria must be a list.');
    }

    skillsList.forEach(skill => {
        if (!skill || typeof skill.tag !== 'string' || !skill.tag.trim()) {
            throw createValidationError('Each job skill criterion must have a non-empty tag.');
        }
        if (!Number.isFinite(skill.weight) || skill.weight < 0 || skill.weight > 100) {
            throw createValidationError('Each job skill weight must be a number between 0 and 100.');
        }
    });

    const targetDegree = config.targetDegree === undefined || config.targetDegree === null
        ? 'None'
        : config.targetDegree;
    if (!VALID_DEGREES.includes(targetDegree)) {
        throw createValidationError('Target degree is not a supported degree level.');
    }

    const targetField = config.targetField === undefined || config.targetField === null
        ? ''
        : config.targetField;
    if (typeof targetField !== 'string') {
        throw createValidationError('Target education field must be text.');
    }

    const hasExperienceCriteria = minExperience > 0 ||
        (Number.isFinite(benchmarkExperience) && benchmarkExperience > 0);
    const hasSkillCriteria = skillsList.some(skill => skill.weight > 0);
    const hasEducationCriteria = targetDegree !== 'None' || targetField.trim().length > 0;
    const effectiveWeights = {
        experience: hasExperienceCriteria ? weights.experience : 0,
        skills: hasSkillCriteria ? weights.skills : 0,
        education: hasEducationCriteria ? weights.education : 0
    };

    if (!Object.values(effectiveWeights).some(weight => weight > 0)) {
        throw createValidationError(
            'Configure at least one weighted experience, skill, or education criterion before scoring.',
            'SCORING_CRITERIA_MISSING'
        );
    }

    return {
        weights,
        effectiveWeights,
        hasExperienceCriteria,
        hasSkillCriteria,
        hasEducationCriteria,
        minExperience,
        benchmarkExperience: Number.isFinite(benchmarkExperience) ? benchmarkExperience : null,
        skillsList,
        targetDegree,
        targetField: targetField.trim()
    };
};

const validateCandidateForScoring = (candidate) => {
    if (!candidate || typeof candidate !== 'object') {
        throw createValidationError('Candidate profile is required.');
    }

    const yearsExperience = candidate.years_experience === undefined || candidate.years_experience === null
        ? 0
        : candidate.years_experience;
    if (!Number.isFinite(yearsExperience) || yearsExperience < 0) {
        throw createValidationError('Candidate experience must be a non-negative number.');
    }

    if (candidate.skills !== undefined && !Array.isArray(candidate.skills)) {
        throw createValidationError('Candidate skills must be a list.');
    }
    if ((candidate.skills || []).some(skill => typeof skill !== 'string')) {
        throw createValidationError('Candidate skills must contain text values.');
    }

    if (
        candidate.education_degree !== undefined &&
        candidate.education_degree !== null &&
        !VALID_DEGREES.includes(candidate.education_degree)
    ) {
        throw createValidationError('Candidate degree is not a supported degree level.');
    }
    if (
        candidate.education_field !== undefined &&
        candidate.education_field !== null &&
        typeof candidate.education_field !== 'string'
    ) {
        throw createValidationError('Candidate education field must be text.');
    }

    return {
        yearsExperience,
        skills: candidate.skills || [],
        educationDegree: candidate.education_degree || 'None',
        educationField: candidate.education_field || ''
    };
};

module.exports = { validateScoringConfig, validateCandidateForScoring };
