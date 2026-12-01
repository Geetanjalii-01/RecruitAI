const Candidate = require('../models/Candidate');
const { getPrediction } = require('./mlService');
const { validateScoringConfig } = require('./scoringValidation');

const activeRecalculations = new Set();

const acquireRecalculationLock = (userId) => {
    const key = String(userId);
    if (!userId || activeRecalculations.has(key)) return null;

    activeRecalculations.add(key);
    return () => activeRecalculations.delete(key);
};

const applyPredictionToCandidate = (candidate, predictionData) => {
    const currentPrediction = candidate.prediction || {};
    const existingPrediction = typeof currentPrediction.toObject === 'function'
        ? currentPrediction.toObject()
        : { ...currentPrediction };

    candidate.prediction = {
        ...existingPrediction,
        success_score:    predictionData.success_score,
        analysis:         predictionData.analysis,
        chart_url:        predictionData.chart_base64,
        explainability:   predictionData.explainability || [],
        skillEvidence:    predictionData.skillEvidence ?? currentPrediction.skillEvidence,
        duplicateFound:   predictionData.duplicateFound ?? currentPrediction.duplicateFound,
        authenticityFlag: predictionData.authenticityFlag ?? currentPrediction.authenticityFlag,
        disqualified:     predictionData.disqualified || false,
        missingMustHaves: predictionData.missingMustHaves || []
    };
};

const recalculateCandidatesForConfig = async (jobConfig, userId) => {
    if (!jobConfig || String(jobConfig.userId) !== String(userId)) {
        throw new Error('Job configuration does not belong to the authenticated user.');
    }

    validateScoringConfig(jobConfig);

    let candidates;
    try {
        candidates = await Candidate.find({ user: userId, resumeValidated: true });
    } catch (error) {
        console.error('Failed to load candidates for prediction recalculation:', error);
        return {
            totalCandidates: null,
            updatedCount: 0,
            failedCandidateIds: [],
            updatedCandidates: [],
            errorMessage: 'Eligible candidates could not be loaded.'
        };
    }

    const result = {
        totalCandidates: candidates.length,
        updatedCount: 0,
        failedCandidateIds: [],
        updatedCandidates: [],
        errorMessage: null
    };

    for (const candidate of candidates) {
        try {
            const predictionData = await getPrediction(candidate, jobConfig);
            if (
                !predictionData ||
                !Number.isFinite(predictionData.success_score) ||
                predictionData.success_score < 0 ||
                predictionData.success_score > 100 ||
                typeof predictionData.analysis !== 'string'
            ) {
                throw new Error('Prediction service returned an invalid result.');
            }

            applyPredictionToCandidate(candidate, predictionData);
            await candidate.save();
            result.updatedCount++;
            result.updatedCandidates.push(candidate);
        } catch (error) {
            console.error(`Failed to recalculate candidate ${candidate._id}:`, error);
            result.failedCandidateIds.push(String(candidate._id));
        }
    }

    return result;
};

const hasRecalculationFailures = (result) =>
    Boolean(result.errorMessage) || result.failedCandidateIds.length > 0;

const hasNoEligibleCandidates = (result) => result.totalCandidates === 0;

const createNoEligibleCandidatesNotice = (context) => ({
    code: 'NO_ELIGIBLE_CANDIDATES',
    message: `${context}, but no eligible candidates were available for recalculation.`
});

const addRecalculationNotice = (document, notice) => {
    const data = typeof document?.toObject === 'function'
        ? document.toObject()
        : { ...document };
    return { ...data, recalculation: notice };
};

const createRecalculationFailurePayload = (context, result) => ({
    code: 'PREDICTION_RECALCULATION_FAILED',
    error: result.errorMessage
        ? `${context} was saved, but ${result.errorMessage}`
        : `${context} was saved, but predictions were updated for ${result.updatedCount} of ${result.totalCandidates} eligible candidates.`,
    totalCandidates: result.totalCandidates,
    updatedCount: result.updatedCount,
    failedCandidateIds: result.failedCandidateIds
});

module.exports = {
    acquireRecalculationLock,
    applyPredictionToCandidate,
    recalculateCandidatesForConfig,
    hasRecalculationFailures,
    hasNoEligibleCandidates,
    createNoEligibleCandidatesNotice,
    addRecalculationNotice,
    createRecalculationFailurePayload
};
