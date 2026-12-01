import React, { useEffect, useState } from 'react';
import { Trophy, TrendingUp, Loader2, ArrowUpRight } from 'lucide-react';
import { userAPI } from '../services/api';
import { useNavigate } from 'react-router-dom';
import GlowCard from './ui/GlowCard'; 

const Leaderboard = ({ refreshKey = 0 }) => {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchTop = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await userAPI.getTopCandidates();
        setCandidates(data);
      } catch (err) {
        console.error("Failed to load leaderboard:", err);
        setError('Leaderboard could not be refreshed.');
      } finally {
        setLoading(false);
      }
    };
    fetchTop();
  }, [refreshKey]);

  return (
    <GlowCard className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-600">
          <Trophy className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-950">Top candidates</h3>
          <p className="text-xs text-slate-500">Ranked by verified match score</p>
        </div>
        {loading && <Loader2 className="ml-auto h-4 w-4 animate-spin text-primary-600" aria-label="Refreshing leaderboard" />}
      </div>

      {error && (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800" role="status">
          {error}
        </p>
      )}
      {loading && candidates.length === 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading ranked candidates...
        </div>
      )}
      {!loading && candidates.length === 0 && !error && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
          <Trophy className="mx-auto h-5 w-5 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-700">No ranked candidates yet</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">Verified candidates appear here after scoring.</p>
        </div>
      )}

      <div className="space-y-2">
        {candidates.map((cand, idx) => (
          <button
            key={cand._id}
            type="button"
            onClick={() => navigate(`/candidate/${cand._id}`)}
            className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3 text-left transition-colors hover:border-primary-200 hover:bg-primary-50/30 focus-visible:outline-none"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className={`grid h-7 w-7 flex-shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums
                ${idx === 0 ? 'bg-amber-100 text-amber-800' :
                  idx === 1 ? 'bg-slate-100 text-slate-700' :
                  idx === 2 ? 'bg-orange-100 text-orange-800' : 'bg-slate-50 text-slate-500'}`}>
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">{cand.name}</p>
                <p className="truncate text-xs text-slate-500">{cand.email}</p>
              </div>
            </div>
            
            <div className="flex flex-shrink-0 items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold tabular-nums text-emerald-700">
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                {Number.isFinite(cand.prediction?.success_score) ? `${cand.prediction.success_score.toFixed(1)}%` : '—'}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 transition-colors group-hover:text-primary-600" aria-hidden="true" />
            </div>
          </button>
        ))}
      </div>
    </GlowCard>
  );
};

export default Leaderboard;