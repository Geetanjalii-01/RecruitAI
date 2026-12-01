const toCandidateResponse = (candidate) => {
    const data = typeof candidate.toObject === 'function'
        ? candidate.toObject()
        : { ...candidate };
    const isVerified = data.resumeValidated === true;

    data.resumeValidated = isVerified;
    if (!isVerified && data.prediction) {
        data.prediction.success_score = undefined;
        data.prediction.analysis = undefined;
        data.prediction.chart_url = undefined;
        data.prediction.explainability = [];
        data.prediction.disqualified = false;
        data.prediction.missingMustHaves = [];
    }

    return data;
};

module.exports = { toCandidateResponse };
