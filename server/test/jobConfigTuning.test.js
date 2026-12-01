const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let config;
let events;
let recalculationResult;
let recalculationConfig;
let recalculationUserId;
let recalculationLockBusy;
let configFilter;
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (parent?.filename.endsWith('jobConfigController.js')) {
        if (request === '../models/JobConfig') {
            const JobConfigModel = function (data) {
                Object.assign(this, data);
                this.save = async () => events.push('config-saved');
            };
            JobConfigModel.findOne = filter => {
                configFilter = filter;
                return { sort: async () => config };
            };
            JobConfigModel.updateMany = async () => events.push('existing-config-deactivated');
            return JobConfigModel;
        }
        if (request === '../utils/resumeParser') {
            return { extractTextFromPDF: async () => '' };
        }
        if (request === '../services/geminiService') {
            return { parseResumeWithGemini: async () => ({}), getSkillsWithEmbeddings: async () => [] };
        }
        if (request === '../services/predictionRecalculation') {
            return {
                acquireRecalculationLock: () => {
                    if (recalculationLockBusy) return null;
                    return () => events.push('lock-released');
                },
                recalculateCandidatesForConfig: async (jobConfig, userId) => {
                    events.push('recalculation');
                    recalculationConfig = jobConfig;
                    recalculationUserId = userId;
                    return recalculationResult;
                },
                hasRecalculationFailures: result =>
                    Boolean(result.errorMessage) || result.failedCandidateIds.length > 0,
                hasNoEligibleCandidates: result => result.totalCandidates === 0,
                createNoEligibleCandidatesNotice: context => ({
                    code: 'NO_ELIGIBLE_CANDIDATES',
                    message: `${context}, but no eligible candidates were available for recalculation.`
                }),
                addRecalculationNotice: (document, notice) => ({
                    ...document,
                    recalculation: notice
                }),
                createRecalculationFailurePayload: (context, result) => ({
                    code: 'PREDICTION_RECALCULATION_FAILED',
                    error: `${context} was saved, but recalculation failed for ${result.failedCandidateIds.length} candidate(s).`,
                    totalCandidates: result.totalCandidates,
                    updatedCount: result.updatedCount,
                    failedCandidateIds: result.failedCandidateIds
                })
            };
        }
    }
    return originalLoad.call(this, request, parent, isMain);
};
const controller = require('../controllers/jobConfigController');
Module._load = originalLoad;

const createConfig = () => ({
    _id: 'active-config',
    userId: 'owner',
    isActive: true,
    minExperience: 1,
    targetDegree: 'None',
    targetField: '',
    experienceWeight: 40,
    skillsWeight: 40,
    educationWeight: 20,
    skillsList: [{
        tag: 'javascript',
        weight: 50,
        importance: 'Important',
        category: 'Language',
        source: 'manual',
        sampleSize: 0
    }],
    versionHistory: [],
    save: async () => events.push('config-saved')
});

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

const reset = () => {
    config = createConfig();
    events = [];
    recalculationResult = {
        totalCandidates: 2,
        updatedCount: 2,
        failedCandidateIds: [],
        updatedCandidates: [],
        errorMessage: null
    };
    recalculationConfig = null;
    recalculationUserId = null;
    recalculationLockBusy = false;
    configFilter = null;
};

test('saving active scoring weights recalculates candidates after JobConfig save', async () => {
    reset();
    const res = createResponse();

    await controller.updateJobConfig({
        user: { id: 'owner' },
        body: { experienceWeight: 60 }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(config.experienceWeight, 60);
    assert.deepEqual(configFilter, { isActive: true, userId: 'owner' });
    assert.equal(recalculationConfig, config);
    assert.equal(recalculationUserId, 'owner');
    assert.equal(config.versionHistory[0].educationWeight, 20);
    assert.ok(events.indexOf('config-saved') < events.indexOf('recalculation'));
    assert.equal(res.body, config);
});

test('returns a no-eligible-candidates notice without treating the no-op as a failure', async () => {
    reset();
    recalculationResult = {
        totalCandidates: 0,
        updatedCount: 0,
        failedCandidateIds: [],
        updatedCandidates: [],
        errorMessage: null
    };
    const res = createResponse();

    await controller.updateJobConfig({
        user: { id: 'owner' },
        body: { experienceWeight: 60 }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.recalculation.code, 'NO_ELIGIBLE_CANDIDATES');
    assert.equal(
        res.body.recalculation.message,
        'Scoring model updated, but no eligible candidates were available for recalculation.'
    );
    assert.equal(res.body.experienceWeight, 60);
    assert.ok(events.includes('config-saved'));
});

test('creating a job configuration recalculates the authenticated user candidate pool', async () => {
    reset();
    const res = createResponse();

    await controller.createJobConfig({
        user: { id: 'owner' },
        body: {
            jobTitle: 'Software Engineer',
            minExperience: 1,
            targetDegree: 'None',
            targetField: '',
            experienceWeight: 40,
            skillsWeight: 40,
            educationWeight: 20,
            manualSkills: [{ tag: 'JavaScript', weight: 50, importance: 'Important' }]
        }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(recalculationUserId, 'owner');
    assert.equal(recalculationConfig.userId, 'owner');
    assert.ok(events.indexOf('config-saved') < events.indexOf('recalculation'));
});

test('reports partial recalculation failure after saving weights', async () => {
    reset();
    recalculationResult = {
        totalCandidates: 2,
        updatedCount: 1,
        failedCandidateIds: ['candidate-2'],
        updatedCandidates: [],
        errorMessage: null
    };
    const res = createResponse();

    await controller.updateJobConfig({
        user: { id: 'owner' },
        body: { experienceWeight: 60 }
    }, res);

    assert.equal(res.statusCode, 500);
    assert.equal(res.body.code, 'PREDICTION_RECALCULATION_FAILED');
    assert.match(res.body.error, /was saved, but recalculation failed/);
    assert.deepEqual(res.body.failedCandidateIds, ['candidate-2']);
    assert.ok(events.includes('config-saved'));
});

test('rejects duplicate tuning while recalculation is in progress', async () => {
    reset();
    recalculationLockBusy = true;
    const res = createResponse();

    await controller.updateJobConfig({
        user: { id: 'owner' },
        body: { experienceWeight: 60 }
    }, res);

    assert.equal(res.statusCode, 409);
    assert.equal(events.includes('config-saved'), false);
    assert.equal(events.includes('recalculation'), false);
});

test('rollback restores education weight and recalculates scores with the restored config', async () => {
    reset();
    config.educationWeight = 35;
    config.versionHistory.push({
        experienceWeight: 40,
        skillsWeight: 40,
        educationWeight: 20,
        targetDegree: 'None',
        targetField: '',
        skillsList: config.skillsList
    });
    const res = createResponse();

    await controller.rollbackJobConfig({ user: { id: 'owner' } }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(config.educationWeight, 20);
    assert.equal(recalculationConfig, config);
    assert.equal(recalculationUserId, 'owner');
    assert.ok(events.indexOf('config-saved') < events.indexOf('recalculation'));
});
