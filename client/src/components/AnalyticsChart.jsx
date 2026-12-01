import React, { useEffect, useState } from 'react';
import { TrendingUp, Award } from 'lucide-react';
import GlowCard from './ui/GlowCard';

const AnalyticsChart = ({ prediction }) => {
  const [chartFailed, setChartFailed] = useState(false);
  const chartImage = prediction?.chart_base64 || prediction?.chart_url;

  useEffect(() => {
    setChartFailed(false);
  }, [chartImage]);

  if (!prediction) return null;

  // Handle both old and new field names for robustness
  const { success_score } = prediction;

  const getScoreLabel = (score) => {
    if (score >= 80) return 'Strong alignment';
    if (score >= 60) return 'Good alignment';
    return 'Review recommended';
  };

  const hasScore = Number.isFinite(success_score) && success_score >= 0 && success_score <= 100;
  const displayScore = hasScore ? success_score : null;

  return (
    <div className="space-y-6">
      
      <GlowCard className="ai-score-card p-6 sm:p-7">
        <div className="flex items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">
              <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" aria-hidden="true" />
              AI assessment
            </p>
            <h3 className="mt-1 text-lg font-semibold tracking-tight text-slate-950">
              Candidate match score
            </h3>
            <p className="mt-1 text-sm leading-5 text-slate-500">
              Based on the configured role criteria
            </p>
            {hasScore && (
              <span className={`status-pill mt-4 ${
                displayScore >= 80
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : displayScore >= 60
                    ? 'border-sky-200 bg-sky-50 text-sky-700'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}>
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                {getScoreLabel(displayScore)}
              </span>
            )}
          </div>
          {hasScore ? (
            <div
              className="score-ring grid h-24 w-24 flex-shrink-0 place-items-center rounded-full sm:h-28 sm:w-28"
              style={{ '--score-progress': `${displayScore * 3.6}deg` }}
              role="img"
              aria-label={`Candidate match score ${displayScore}%`}
            >
              <div className="score-ring__inner flex flex-col text-center">
                <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-950 sm:text-3xl">
                  {displayScore.toFixed(1)}%
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">score</span>
              </div>
            </div>
          ) : (
            <div className="grid h-24 w-24 flex-shrink-0 place-items-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400 sm:h-28 sm:w-28">
              <Award className="h-7 w-7" aria-hidden="true" />
            </div>
          )}
        </div>
      </GlowCard>

      {/* 2. Radar Chart */}
      {chartImage && (
        <GlowCard className="p-5 sm:p-6">
          <div className="flex items-center space-x-2 mb-6">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary-50 text-primary-700">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-slate-950">
              Configured Criteria Comparison
            </h3>
          </div>
          
          <div className="flex min-h-[250px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50/50 p-2">
            {chartFailed ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">
                Criteria chart is unavailable. The score and analysis remain available.
              </p>
            ) : (
              <img
                src={chartImage.startsWith('data:') ? chartImage : `data:image/png;base64,${chartImage}`}
                alt="Candidate and target criteria comparison chart"
                className="h-auto w-full max-w-[300px] object-contain"
                onError={() => setChartFailed(true)}
              />
            )}
          </div>
          
          <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-blue-500/20 border border-blue-500 rounded-sm"></div>
                <span>Candidate</span>
            </div>
            <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-orange-500/20 border border-orange-500 rounded-sm"></div>
                <span>Target Criteria</span>
            </div>
          </div>
        </GlowCard>
      )}

      {/* 3. AI Analysis Text (If not handled in parent, we show it here as backup) */}
      {/* Note: In the CandidateDetails.jsx update, we moved the analysis text 
         OUTSIDE this component to be its own card. 
         However, keeping a small fallback here is good practice in case this component is used elsewhere.
      */}
      {/* {analysis && (
        <GlowCard className="p-5 bg-gradient-to-br from-white to-slate-50 border-l-4 border-l-primary-500">
          <h4 className="flex items-center gap-2 font-semibold text-slate-900 mb-2">
            <FileText className="w-4 h-4 text-primary-600" />
            AI Insights
          </h4>
          <p className="text-sm text-slate-600 leading-relaxed">
            {analysis}
          </p>
        </GlowCard>
      )} */}
      
    </div>
  );
};

export default AnalyticsChart;