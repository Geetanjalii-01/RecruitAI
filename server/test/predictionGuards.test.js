const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let candidate;
let activeConfig;
let prediction;
let parsedResume;
let predictionCalls = 0;
let saves = 0;
let candidateFindCalls = 0;
let tunedSkills = null;
let recalculationCalls = 0;
let performRecalculation = async () => ({
    totalCandidates: 0,
    updatedCount: 0,
    failedCandidateIds: [],
    updatedCandidates: [],
    errorMessage: null
});

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (parent?.filename.endsWith('candidateController.js')) {
        if (request === '../models/Candidate') {
            const CandidateModel = function (data) {
                Object.assign(this, data);
                this.save = async () => { saves++; };
            };
            CandidateModel.findOne = async () => {
                candidateFindCalls++;
                return candidate;
            };
            return CandidateModel;
        }
        if (request === '../models/JobConfig') {
            const createQuery = () => ({
                sort: async () => activeConfig,
                then: (resolve, reject) => Promise.resolve(activeConfig).then(resolve, reject)
            });
            return { findOne: createQuery };
        }
        if (request === '../models/User') return { findById: async () => ({ username: 'Reviewer' }) };
        if (request === '../utils/resumeParser') return { extractTextFromPDF: async () => '' };
        if (request === '../services/geminiService') {
            return {
                parseResumeWithGemini: async () => parsedResume,
                getSkillsWithEmbeddings: async () => []
            };
        }
        if (request === '../services/mlService') {
            return {
                getPrediction: async () => {
                    predictionCalls++;
                    return prediction;
                },
                tuneWeights: async () => tunedSkills
            };
        }
        if (request === '../services/predictionRecalculation') {
            return {
                acquireRecalculationLock: () => () => {},
                applyPredictionToCandidate: (target, predictionData) => {
                    target.prediction = {
                        ...target.prediction.toObject(),
                        success_score: predictionData.success_score,
                        analysis: predictionData.analysis,
                        chart_url: predictionData.chart_base64,
                        explainability: predictionData.explainability || [],
                        skillEvidence: predictionData.skillEvidence || [],
                        duplicateFound: predictionData.duplicateFound || false,
                        authenticityFlag: predictionData.authenticityFlag || false,
                        disqualified: predictionData.disqualified || false,
                        missingMustHaves: predictionData.missingMustHaves || []
                    };
                },
                recalculateCandidatesForConfig: async (...args) => {
                    recalculationCalls++;
                    return performRecalculation(...args);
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
                    error: `${context} failed`,
                    ...result
                })
            };
        }
    }
    return originalLoad.call(this, request, parent, isMain);
};
const controller = require('../controllers/candidateController');
Module._load = originalLoad;

const createCandidate = (resumeValidated = true) => ({
    _id: 'candidate-id',
    resumeValidated,
    years_experience: 1,
    skills: [],
    hr_ratings: [],
    education_degree: 'None',
    education_field: '',
    prediction: { toObject: () => ({ duplicateFound: false }) },
    save: async () => { saves++; }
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

const request = { params: { id: 'candidate-id' }, user: { id: 'user-id' } };

test('rejects invalid scanned resume uploads before candidate creation', async () => {
    parsedResume = { is_resume: false, skills: [], years_experience: 0 };
    candidateFindCalls = 0;
    saves = 0;
    const res = createResponse();

    await controller.uploadResume({
        file: { buffer: Buffer.from('mock pdf bytes') },
        user: { id: 'user-id' }
    }, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /valid resume PDF/);
    assert.equal(candidateFindCalls, 0);
    assert.equal(saves, 0);
});

test('saves a classified resume as verified without inventing a prediction', async () => {
    parsedResume = {
        is_resume: true,
        name: 'Test Candidate',
        email: 'test@example.invalid',
        skills: [{ tag: 'JavaScript' }],
        years_experience: 0,
        education_degree: 'None',
        education_field: '',
        skills_evidence: []
    };
    candidate = null;
    saves = 0;
    const res = createResponse();

    await controller.uploadResume({
        file: { buffer: Buffer.from('mock pdf bytes') },
        user: { id: 'user-id' }
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.resumeValidated, true);
    assert.equal(res.body.prediction.success_score, 0);
    assert.equal(res.body.prediction.analysis, 'Not yet analyzed.');
    assert.equal(saves, 1);
});

test('does not call prediction service without an active job configuration', async () => {
    candidate = createCandidate(true);
    activeConfig = null;
    predictionCalls = 0;
    const res = createResponse();

    await controller.predictCandidate(request, res);

    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /active job configuration/);
    assert.equal(predictionCalls, 0);
});

test('does not trust or score legacy candidates without verified resumes', async () => {
    candidate = createCandidate(true);
    delete candidate.resumeValidated;
    activeConfig = null;
    predictionCalls = 0;
    saves = 0;
    const res = createResponse();

    await controller.predictCandidate(request, res);

    assert.equal(res.statusCode, 409);
    assert.match(res.body.error, /Re-upload the original resume PDF/);
    assert.equal(predictionCalls, 0);
    assert.equal(saves, 0);
});

test('keeps the successful prediction response and accepts score zero', async () => {
    candidate = createCandidate(true);
    activeConfig = {
        experienceWeight: 100,
        skillsWeight: 0,
        educationWeight: 0,
        minExperience: 1,
        targetDegree: 'None',
        targetField: '',
        skillsList: [],
        goldStandardBenchmark: { avgYearsExperience: 3 }
    };
    prediction = {
        success_score: 0,
        chart_base64: '',
        analysis: 'Experience match: 0/100.',
        explainability: [],
        skillEvidence: [],
        duplicateFound: false,
        authenticityFlag: false,
        disqualified: false,
        missingMustHaves: []
    };
    saves = 0;
    const res = createResponse();

    await controller.predictCandidate(request, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.prediction.success_score, 0);
    assert.equal(saves, 1);
});

test('HR weight tuning recalculates candidates after saving updated JobConfig weights', async () => {
    candidate = createCandidate(true);
    saves = 0;
    candidate.skills = ['JavaScript'];
    activeConfig = {
        _id: 'job-config',
        userId: 'user-id',
        experienceWeight: 40,
        skillsWeight: 40,
        educationWeight: 20,
        minExperience: 1,
        targetDegree: 'None',
        targetField: '',
        skillsList: [{
            tag: 'javascript',
            weight: 50,
            importance: 'Important',
            category: 'Language',
            source: 'manual',
            sampleSize: 0
        }],
        versionHistory: [],
        save: async () => { saves++; }
    };
    tunedSkills = [{ ...activeConfig.skillsList[0], weight: 55, source: 'learned' }];
    recalculationCalls = 0;
    performRecalculation = async () => {
        candidate.prediction = {
            success_score: 82,
            analysis: 'Recalculated candidate score.'
        };
        return {
            totalCandidates: 1,
            updatedCount: 1,
            failedCandidateIds: [],
            updatedCandidates: [candidate],
            errorMessage: null
        };
    };
    const res = createResponse();

    await controller.rateCandidate({
        params: { id: 'candidate-id' },
        body: { rating: 8 },
        user: { id: 'user-id' }
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(recalculationCalls, 1);
    assert.equal(res.body.prediction.success_score, 82);
    assert.equal(activeConfig.skillsList[0].weight, 55);
    assert.equal(activeConfig.versionHistory[0].educationWeight, 20);
    assert.equal(saves, 2);
});
