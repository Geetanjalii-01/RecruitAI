import test from 'node:test';
import assert from 'node:assert/strict';
import { getRankedCsvCandidates } from './candidateCsv.js';

const candidate = (id, overrides = {}) => {
  const { prediction = {}, ...candidateOverrides } = overrides;
  return {
    _id: id,
    resumeValidated: true,
    years_experience: 0,
    ...candidateOverrides,
    prediction: {
      success_score: 75,
      analysis: 'Skills match: 75/100.',
      ...prediction
    }
  };
};

test('CSV candidates must be verified, scored, and have completed analysis', () => {
  const candidates = [
    candidate('verified'),
    candidate('unverified', { resumeValidated: false }),
    candidate('missing-score', { prediction: { success_score: undefined } }),
    candidate('missing-analysis', { prediction: { analysis: '' } }),
    candidate('not-analyzed', { prediction: { analysis: 'Not yet analyzed.' } })
  ];

  assert.deepEqual(
    getRankedCsvCandidates(candidates).map(item => item._id),
    ['verified']
  );
});

test('a genuine zero-percent prediction is eligible for CSV export', () => {
  const zeroScore = candidate('zero-score', {
    prediction: { success_score: 0, analysis: 'Analyzed: 0/100.' }
  });

  assert.deepEqual(getRankedCsvCandidates([zeroScore]), [zeroScore]);
});

test('CSV rank order follows score rather than dashboard experience order', () => {
  const candidates = [
    candidate('more-experience-lower-score', {
      years_experience: 12,
      prediction: { success_score: 40 }
    }),
    candidate('less-experience-higher-score', {
      years_experience: 2,
      prediction: { success_score: 90 }
    })
  ];

  assert.deepEqual(
    getRankedCsvCandidates(candidates).map(item => item._id),
    ['less-experience-higher-score', 'more-experience-lower-score']
  );
});
