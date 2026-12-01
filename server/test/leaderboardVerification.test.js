const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let candidateFilter;
let candidateSort;
let candidateLimit;
const eligibleCandidates = Array.from({ length: 12 }, (_, index) => {
    const prediction = {
        success_score: 100 - index,
        analysis: 'Analyzed.'
    };
    if (index === 0 || index > 1) prediction.disqualified = false;
    if (index === 1) prediction.disqualified = null;

    return {
        _id: `eligible-${index + 1}`,
        user: 'mock-user',
        resumeValidated: true,
        prediction
    };
});
const candidateRecords = [
    {
        _id: 'disqualified',
        user: 'mock-user',
        resumeValidated: true,
        prediction: { success_score: 101, analysis: 'Analyzed.', disqualified: true }
    },
    ...eligibleCandidates,
    {
        _id: 'other-user',
        user: 'other-user',
        resumeValidated: true,
        prediction: { success_score: 102, analysis: 'Analyzed.', disqualified: false }
    }
];
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (parent?.filename.endsWith('userController.js')) {
        if (request === '../models/User') return {};
        if (request === '../models/Candidate') {
            return {
                find(filter) {
                    candidateFilter = filter;
                    return {
                        sort(sort) {
                            candidateSort = sort;
                            return this;
                        },
                        limit(limit) {
                            candidateLimit = limit;
                            return this;
                        },
                        select: async () => {
                            const scoreFilter = candidateFilter['prediction.success_score'];
                            const analysisFilter = candidateFilter['prediction.analysis'];
                            const disqualifiedFilter = candidateFilter['prediction.disqualified'];
                            const [sortField, sortDirection] = Object.entries(candidateSort)[0];

                            return candidateRecords
                                .filter(candidate => {
                                    const prediction = candidate.prediction || {};
                                    const score = prediction.success_score;
                                    return candidate.user === candidateFilter.user &&
                                        candidate.resumeValidated === candidateFilter.resumeValidated &&
                                        typeof score === 'number' &&
                                        score >= scoreFilter.$gte &&
                                        score <= scoreFilter.$lte &&
                                        typeof prediction.analysis === 'string' &&
                                        !analysisFilter.$nin.includes(prediction.analysis) &&
                                        !(disqualifiedFilter?.$ne === true && prediction.disqualified === true);
                                })
                                .sort((a, b) =>
                                    sortDirection *
                                    (a.prediction[sortField.split('.').pop()] - b.prediction[sortField.split('.').pop()])
                                )
                                .slice(0, candidateLimit);
                        }
                    };
                }
            };
        }
        if (request === '../models/JobConfig') return {};
        if (request === '../utils/encryption') return { encrypt: value => value };
    }
    return originalLoad.call(this, request, parent, isMain);
};
const controller = require('../controllers/userController');
Module._load = originalLoad;

const callTopCandidates = async () => {
    const res = {
        statusCode: 200,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };

    await controller.getTopCandidates({ user: { id: 'mock-user' } }, res);
    return res;
};

test('leaderboard excludes disqualified candidates but includes false and legacy missing values', async () => {
    const res = await callTopCandidates();

    assert.equal(res.statusCode, 200);
    const returnedIds = res.body.map(candidate => candidate._id);
    assert.ok(returnedIds.includes('eligible-1'));
    assert.ok(returnedIds.includes('eligible-3'));
    assert.ok(!returnedIds.includes('disqualified'));
    assert.deepEqual(candidateFilter['prediction.disqualified'], { $ne: true });
});

test('MongoDB $ne true semantics include false, null, and missing values only', async () => {
    const res = await callTopCandidates();
    const returnedIds = res.body.map(candidate => candidate._id);

    assert.ok(returnedIds.includes('eligible-1'));
    assert.ok(returnedIds.includes('eligible-2'));
    assert.ok(returnedIds.includes('eligible-3'));
    assert.ok(!returnedIds.includes('disqualified'));
    assert.deepEqual(candidateFilter['prediction.disqualified'], { $ne: true });
});

test('leaderboard retains verified-score checks, descending sort, and top-ten limit', async () => {
    const res = await callTopCandidates();

    assert.equal(res.body.length, 10);
    assert.deepEqual(
        res.body.map(candidate => candidate._id),
        Array.from({ length: 10 }, (_, index) => `eligible-${index + 1}`)
    );
    assert.deepEqual(
        res.body.map(candidate => candidate.prediction.success_score),
        Array.from({ length: 10 }, (_, index) => 100 - index)
    );
    assert.equal(candidateFilter.user, 'mock-user');
    assert.equal(candidateFilter.resumeValidated, true);
    assert.deepEqual(candidateFilter['prediction.success_score'], {
        $type: 'number',
        $gte: 0,
        $lte: 100
    });
    assert.deepEqual(candidateSort, { 'prediction.success_score': -1 });
    assert.equal(candidateLimit, 10);
});
