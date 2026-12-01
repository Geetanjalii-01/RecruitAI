export const hasValidCandidateScore = (candidate) =>
  candidate.resumeValidated === true &&
  Number.isFinite(candidate.prediction?.success_score) &&
  candidate.prediction.success_score >= 0 &&
  candidate.prediction.success_score <= 100 &&
  typeof candidate.prediction.analysis === 'string' &&
  candidate.prediction.analysis.trim() !== 'Not yet analyzed.';

export const getRankedCsvCandidates = (candidates) =>
  candidates
    .filter((candidate) =>
      hasValidCandidateScore(candidate) &&
      candidate.prediction.analysis.trim().length > 0
    )
    .sort((a, b) => b.prediction.success_score - a.prediction.success_score);
