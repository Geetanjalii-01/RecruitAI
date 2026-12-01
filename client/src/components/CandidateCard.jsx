import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, GraduationCap, ChevronRight, AlertTriangle, Layers } from 'lucide-react';
import GlowCard from './ui/GlowCard'; 

const CandidateCard = ({ candidate, blindMode = false, rank }) => {
  const navigate = useNavigate();

  const getAnonName = (id) => {
    if (!id) return 'Candidate #XXXXX';
    return `Candidate #${id.slice(-5).toUpperCase()}`;
  };

  const name = blindMode ? getAnonName(candidate._id) : (candidate.name || 'Unknown Candidate');
  const email = blindMode ? '[Email Hidden]' : candidate.email;
  const summary = blindMode ? 'Summary hidden in blind review mode.' : candidate.summary;
  const expYears = candidate.years_experience !== undefined ? candidate.years_experience : (candidate.experience_years || 0);
  const prediction = candidate.prediction;
  const hasValidPrediction =
    candidate.resumeValidated === true &&
    Number.isFinite(prediction?.success_score) &&
    prediction.success_score >= 0 &&
    prediction.success_score <= 100 &&
    typeof prediction.analysis === 'string' &&
    prediction.analysis.trim() !== 'Not yet analyzed.';
  const explainability = Array.isArray(prediction?.explainability)
    ? prediction.explainability.filter(item => item && typeof item.tag === 'string')
    : [];
  const matches = explainability.filter(item => item.type === 'match');
  const mismatches = explainability.filter(item => item.type === 'mismatch');
  const pipelineStatus = candidate.pipelineStatus || 'New';
  const statusTone = {
    New: 'border-slate-200 bg-slate-50 text-slate-600',
    Pending: 'border-slate-200 bg-slate-50 text-slate-600',
    Screening: 'border-sky-200 bg-sky-50 text-sky-700',
    Interview: 'border-violet-200 bg-violet-50 text-violet-700',
    Shortlisted: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    Offer: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    Rejected: 'border-rose-200 bg-rose-50 text-rose-700'
  }[pipelineStatus] || 'border-slate-200 bg-slate-50 text-slate-600';

  return (
    <GlowCard
      onClick={() => navigate(`/candidate/${candidate._id}`)}
      className="candidate-card h-full p-5 sm:p-6"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-base font-bold tracking-tight text-slate-950">{name}</h3>
              {candidate.prediction?.duplicateFound && (
                <span className="status-pill border-amber-200 bg-amber-50 text-amber-800">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Duplicate
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-sm text-slate-500">{email}</p>
          </div>
          <ChevronRight className="mt-1 h-4 w-4 flex-shrink-0 text-slate-400" aria-hidden="true" />
        </div>

        {candidate.prediction?.disqualified && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-3 text-xs text-rose-800">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 flex-shrink-0 text-rose-600" aria-hidden="true" />
              <span>Disqualified · missing Must-have skills</span>
            </div>
            {candidate.prediction.missingMustHaves && candidate.prediction.missingMustHaves.length > 0 && (
              <p className="mt-1.5 pl-6 text-xs text-rose-700">
                Missing: {candidate.prediction.missingMustHaves.join(', ')}
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className={`status-pill ${statusTone}`}>
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {pipelineStatus}
          </span>
          <span className="status-pill max-w-full break-words border-slate-200 bg-white text-slate-600">
            <Briefcase className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {expYears} yrs
          </span>
          <span className="status-pill border-slate-200 bg-white text-slate-600">
            <GraduationCap className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {candidate.education_degree || 'Not specified'}
          </span>
        </div>

        <div className="ai-score-panel my-4 flex items-center gap-4 rounded-xl border border-indigo-100/70 p-3.5">
          {hasValidPrediction ? (
            <div
              className="score-ring grid h-14 w-14 flex-shrink-0 place-items-center rounded-full"
              style={{ '--score-progress': `${prediction.success_score * 3.6}deg` }}
              role="img"
              aria-label={`Job match score ${prediction.success_score}%`}
            >
              <div className="score-ring__inner text-[12px] font-bold tabular-nums text-slate-900">
                {prediction.success_score.toFixed(1)}%
              </div>
            </div>
          ) : (
            <div className="grid h-14 w-14 flex-shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-400">
              <Briefcase className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            {Number.isInteger(rank) && (
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-indigo-600">
                Rank #{rank} in current results
              </p>
            )}
            <p className="text-sm font-semibold tracking-tight text-slate-900">
              {hasValidPrediction ? 'Job match' : candidate.resumeValidated === true ? 'Not scored yet' : 'Unverified resume'}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              {hasValidPrediction
                ? 'Calculated against the active job criteria'
                : 'No verified prediction is available'}
            </p>
          </div>
        </div>

        {(matches.length > 0 || mismatches.length > 0) && (
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Matched</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {matches.slice(0, 3).map((item, index) => (
                  <span key={`match-${index}`} className="max-w-full truncate rounded-md border border-emerald-100 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800">
                    {item.tag}
                  </span>
                ))}
                {matches.length > 3 && <span className="px-1 py-1 text-[11px] text-slate-500">+{matches.length - 3}</span>}
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">Gaps</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {mismatches.slice(0, 3).map((item, index) => (
                  <span key={`mismatch-${index}`} className="max-w-full truncate rounded-md border border-amber-100 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                    {item.tag}
                  </span>
                ))}
                {mismatches.length > 3 && <span className="px-1 py-1 text-[11px] text-slate-500">+{mismatches.length - 3}</span>}
              </div>
            </div>
          </div>
        )}

        {summary && (
          <p className="mt-4 line-clamp-2 border-t border-slate-100 pt-3 text-sm leading-6 text-slate-600">
            {summary}
          </p>
        )}

        {candidate.skills && candidate.skills.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
            {candidate.skills.slice(0, 4).map((skill, idx) => (
              <span key={idx} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600">
                {skill}
              </span>
            ))}
            {candidate.skills.length > 4 && (
              <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">
                +{candidate.skills.length - 4}
              </span>
            )}
          </div>
        )}
      </div>
    </GlowCard>
  );
};

export default CandidateCard;