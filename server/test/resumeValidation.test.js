const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidResumeParse } = require('../utils/resumeValidation');
const { toCandidateResponse } = require('../utils/candidateResponse');

test('accepts classified resumes with professional evidence', () => {
    assert.equal(isValidResumeParse({
        is_resume: true,
        skills: [{ tag: 'JavaScript' }]
    }), true);
    assert.equal(isValidResumeParse({
        is_resume: true,
        years_experience: 2
    }), true);
});

test('rejects identity documents, unrelated PDFs, and empty parses', () => {
    assert.equal(isValidResumeParse({ is_resume: false, skills: [{ tag: 'JavaScript' }] }), false);
    assert.equal(isValidResumeParse({ is_resume: true, skills: [], years_experience: 0 }), false);
    assert.equal(isValidResumeParse(null), false);
    assert.equal(isValidResumeParse({
        is_resume: true,
        skills: [{ tag: 'JavaScript' }],
        years_experience: -1
    }), false);
});

test('does not expose cached scores or ranking evidence for unverified legacy candidates', () => {
    const result = toCandidateResponse({
        resumeValidated: undefined,
        prediction: {
            success_score: 87,
            analysis: 'Cached prediction',
            chart_url: 'data:image/svg+xml;base64,abc',
            explainability: [{ type: 'match', tag: 'JavaScript' }],
            disqualified: true,
            missingMustHaves: ['Node.js']
        }
    });

    assert.equal(result.resumeValidated, false);
    assert.equal(result.prediction.success_score, undefined);
    assert.equal(result.prediction.analysis, undefined);
    assert.deepEqual(result.prediction.explainability, []);
    assert.equal(result.prediction.disqualified, false);
    assert.deepEqual(result.prediction.missingMustHaves, []);
});

test('retains a verified zero-percent score', () => {
    const result = toCandidateResponse({
        resumeValidated: true,
        prediction: { success_score: 0, analysis: 'Experience match: 0/100.' }
    });
    assert.equal(result.prediction.success_score, 0);
});
