const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let candidates;
let predictionFor;
let queriedFilter;
let predictionCalls;
let savedCandidates;
let candidateQueryError;
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (parent?.filename.endsWith('predictionRecalculation.js')) {
        if (request === '../models/Candidate') {
            return {
                find: async filter => {
                    queriedFilter = filter;
                    if (candidateQueryError) throw candidateQueryError;
                    return candidates.filter(candidate =>
                        candidate.user === filter.user &&
                        candidate.resumeValidated === filter.resumeValidated
                    );
                }
            };
        }
        if (request === './mlService') {
            return {
                getPrediction: async candidate => {
                    predictionCalls.push(candidate._id);
                    return predictionFor(candidate);
                }
            };
        }
        if (request === './scoringValidation') {
            return { validateScoringConfig: () => ({}) };
        }
    }
    return originalLoad.call(this, request, parent, isMain);
};
const recalculation = require('../services/predictionRecalculation');
Module._load = originalLoad;

const createConfig = (userId = 'owner') => ({
    _id: 'job-config',
    userId,
    experienceWeight: 100,
    skillsWeight: 0,
    educationWeight: 0,
    minExperience: 1,
    targetDegree: 'None',
    targetField: '',
    skillsList: []
});

const createCandidate = (id, user, resumeValidated, save = async () => {}) => ({
    _id: id,
    user,
    resumeValidated,
    years_experience: 2,
    skills: ['JavaScript'],
    prediction: {
        toObject: () => ({
            analysis: 'Previous analysis',
            skillEvidence: [{ tag: 'JavaScript', quote: 'Existing evidence' }],
            duplicateFound: true,
            customFlag: 'preserved'
        })
    },
    save: async () => {
        savedCandidates.push(id);
        await save();
    }
});

const predictionResult = score => ({
    success_score: score,
    chart_base64: 'updated-chart',
    analysis: `Updated score: ${score}`,
    explainability: [],
    skillEvidence: [{ tag: 'JavaScript', quote: 'Updated evidence' }],
    duplicateFound: false,
    authenticityFlag: false,
    disqualified: false,
    missingMustHaves: []
});

const reset = (nextCandidates) => {
    candidates = nextCandidates;
    predictionFor = candidate => predictionResult(candidate._id === 'first' ? 0 : 75);
    queriedFilter = null;
    predictionCalls = [];
    savedCandidates = [];
    candidateQueryError = null;
};

test('reports zero eligible candidates as a valid no-op', async () => {
    reset([]);

    const result = await recalculation.recalculateCandidatesForConfig(createConfig(), 'owner');

    assert.equal(result.totalCandidates, 0);
    assert.equal(result.updatedCount, 0);
    assert.deepEqual(result.failedCandidateIds, []);
    assert.equal(recalculation.hasRecalculationFailures(result), false);
    assert.equal(recalculation.hasNoEligibleCandidates(result), true);
    assert.deepEqual(predictionCalls, []);
    assert.deepEqual(savedCandidates, []);
});

test('recalculates every verified candidate for the config owner only', async () => {
    const first = createCandidate('first', 'owner', true);
    const second = createCandidate('second', 'owner', true);
    const unverified = createCandidate('unverified', 'owner', false);
    const anotherUser = createCandidate('other-user', 'another-owner', true);
    reset([first, second, unverified, anotherUser]);

    const result = await recalculation.recalculateCandidatesForConfig(createConfig(), 'owner');

    assert.deepEqual(queriedFilter, { user: 'owner', resumeValidated: true });
    assert.deepEqual(predictionCalls, ['first', 'second']);
    assert.deepEqual(savedCandidates, ['first', 'second']);
    assert.equal(result.totalCandidates, 2);
    assert.equal(result.updatedCount, 2);
    assert.deepEqual(result.failedCandidateIds, []);
    assert.equal(recalculation.hasNoEligibleCandidates(result), false);
    assert.equal(first.prediction.success_score, 0);
    assert.equal(first.prediction.analysis, 'Updated score: 0');
    assert.equal(first.prediction.customFlag, 'preserved');
    assert.equal(first.prediction.duplicateFound, false);
    assert.equal(unverified.prediction.success_score, undefined);
    assert.equal(anotherUser.prediction.success_score, undefined);
});

test('reports candidate prediction and persistence failures instead of claiming success', async () => {
    const successful = createCandidate('first', 'owner', true);
    const noPrediction = createCandidate('no-prediction', 'owner', true);
    const saveFailure = createCandidate('save-failure', 'owner', true, async () => {
        throw new Error('mock save failure');
    });
    reset([successful, noPrediction, saveFailure]);
    predictionFor = candidate => candidate._id === 'no-prediction'
        ? null
        : predictionResult(80);

    const originalConsoleError = console.error;
    console.error = () => {};
    let result;
    try {
        result = await recalculation.recalculateCandidatesForConfig(createConfig(), 'owner');
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(result.totalCandidates, 3);
    assert.equal(result.updatedCount, 1);
    assert.deepEqual(result.failedCandidateIds, ['no-prediction', 'save-failure']);
    assert.equal(recalculation.hasRecalculationFailures(result), true);
    assert.equal(recalculation.hasNoEligibleCandidates(result), false);
    assert.equal(
        recalculation.createRecalculationFailurePayload('Scoring weights', result).code,
        'PREDICTION_RECALCULATION_FAILED'
    );
});

test('refuses recalculation when the config belongs to another user', async () => {
    reset([createCandidate('first', 'owner', true)]);

    await assert.rejects(
        recalculation.recalculateCandidatesForConfig(createConfig('other-owner'), 'owner'),
        /does not belong to the authenticated user/
    );
    assert.equal(queriedFilter, null);
});

test('reports candidate query failures as failures, not as an empty result', async () => {
    reset([]);
    candidateQueryError = new Error('mock database query failure');
    const originalConsoleError = console.error;
    console.error = () => {};
    let result;
    try {
        result = await recalculation.recalculateCandidatesForConfig(createConfig(), 'owner');
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(result.totalCandidates, null);
    assert.equal(result.errorMessage, 'Eligible candidates could not be loaded.');
    assert.equal(recalculation.hasRecalculationFailures(result), true);
    assert.equal(recalculation.hasNoEligibleCandidates(result), false);
    assert.deepEqual(predictionCalls, []);
});

test('prevents concurrent recalculation requests for the same user', () => {
    const release = recalculation.acquireRecalculationLock('owner');
    assert.equal(typeof release, 'function');
    assert.equal(recalculation.acquireRecalculationLock('owner'), null);
    const releaseAnotherOwner = recalculation.acquireRecalculationLock('another-owner');
    assert.equal(typeof releaseAnotherOwner, 'function');
    release();
    releaseAnotherOwner();
    const releaseAgain = recalculation.acquireRecalculationLock('owner');
    assert.equal(typeof releaseAgain, 'function');
    releaseAgain();
});
