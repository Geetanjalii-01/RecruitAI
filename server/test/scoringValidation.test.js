const test = require('node:test');
const assert = require('node:assert/strict');
const { getPrediction } = require('../services/mlService');
const { validateScoringConfig } = require('../services/scoringValidation');
const Candidate = require('../models/Candidate');
const JobConfig = require('../models/JobConfig');

const config = (overrides = {}) => ({
    experienceWeight: 40,
    skillsWeight: 40,
    educationWeight: 20,
    minExperience: 0,
    targetDegree: 'None',
    targetField: '',
    skillsList: [],
    ...overrides
});

test('requires an active job configuration with meaningful weighted criteria', async () => {
    assert.throws(() => validateScoringConfig(null), { code: 'SCORING_CRITERIA_MISSING' });
    assert.throws(
        () => validateScoringConfig(config()),
        { code: 'SCORING_CRITERIA_MISSING' }
    );
    await assert.rejects(getPrediction({ years_experience: 0, skills: [] }, null), {
        code: 'SCORING_CRITERIA_MISSING'
    });
});

test('rejects invalid weights and skill criteria before scoring', () => {
    assert.throws(
        () => validateScoringConfig(config({ skillsWeight: 101, minExperience: 1 })),
        /between 0 and 100/
    );
    assert.throws(
        () => validateScoringConfig(config({
            minExperience: 1,
            skillsList: [{ tag: '   ', weight: 50 }]
        })),
        /non-empty tag/
    );
});

test('model defaults do not invent candidate education or job criteria', () => {
    const candidate = new Candidate({
        user: 'mock-user',
        name: 'Test Candidate',
        email: 'test@example.invalid',
        years_experience: 0
    });
    const jobConfig = new JobConfig({
        userId: 'mock-user',
        jobTitle: 'Software Engineer'
    });

    assert.equal(candidate.education_degree, 'None');
    assert.equal(candidate.resumeValidated, undefined);
    assert.equal(jobConfig.targetDegree, 'None');
    assert.equal(jobConfig.goldStandardBenchmark?.avgYearsExperience, undefined);
});

test('prevents the historical 60% score caused by missing skill criteria', async () => {
    const prediction = await getPrediction(
        {
            years_experience: 0,
            skills: [],
            education_degree: 'None',
            education_field: ''
        },
        config({
            experienceWeight: 40,
            skillsWeight: 40,
            educationWeight: 20,
            goldStandardBenchmark: { avgYearsExperience: 5 },
            targetDegree: 'Bachelors'
        })
    );

    assert.equal(prediction.success_score, 0);
    assert.equal(prediction.debug_details.skill, null);
});

test('prevents the historical 100% education score for missing degree and field data', async () => {
    const jobConfig = config({
        educationWeight: 100,
        targetDegree: 'Bachelors',
        targetField: 'Computer Science'
    });

    for (const education of [{}, { education_degree: 'None', education_field: '' }]) {
        const prediction = await getPrediction(
            { years_experience: 0, skills: [], ...education },
            jobConfig
        );
        assert.equal(prediction.success_score, 0);
        assert.equal(prediction.debug_details.edu, 0);
    }
});

test('an empty education field is not treated as a match', async () => {
    const prediction = await getPrediction(
        {
            years_experience: 0,
            skills: [],
            education_degree: 'Bachelors',
            education_field: ''
        },
        config({
            educationWeight: 100,
            targetDegree: 'Bachelors',
            targetField: 'Computer Science'
        })
    );

    assert.equal(prediction.debug_details.edu, 70);
});

test('preserves a genuine zero-percent prediction', async () => {
    const prediction = await getPrediction(
        {
            years_experience: 0,
            skills: [],
            education_degree: 'None',
            education_field: ''
        },
        config({
            experienceWeight: 100,
            goldStandardBenchmark: { avgYearsExperience: 3 },
            minExperience: 1
        })
    );

    assert.equal(prediction.success_score, 0);
    assert.match(prediction.analysis, /Experience match: 0\/100/);
});
