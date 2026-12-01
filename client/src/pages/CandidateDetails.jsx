import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Mail, 
  Briefcase, 
  GraduationCap, 
  Sparkles,
  Loader2,
  AlertCircle,
  Trash2,
  FileText,
  Star,        
  CheckCircle,
  ShieldAlert,
  AlertTriangle,
  FileCheck,
  EyeOff,
  Eye,
  Plus,
  Minus
} from 'lucide-react';
import { candidateAPI } from '../services/api';
import AnalyticsChart from '../components/AnalyticsChart';
import GlowCard from '../components/ui/GlowCard';

const CandidateDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  
  const [candidate, setCandidate] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState(null);
  const [blindMode, setBlindMode] = useState(false);

  // Ratings State
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [isRatingSubmitting, setIsRatingSubmitting] = useState(false);
  const [ratingSuccess, setRatingSuccess] = useState(false);

  useEffect(() => {
    fetchCandidate();
  }, [id]);

  const fetchCandidate = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await candidateAPI.getCandidateById(id);
      
      const candidateData = data.candidate || data;
      setCandidate(candidateData);
      
      if (
        candidateData.resumeValidated === true &&
        Number.isFinite(candidateData.prediction?.success_score) &&
        candidateData.prediction.success_score >= 0 &&
        candidateData.prediction.success_score <= 100 &&
        candidateData.prediction.analysis !== 'Not yet analyzed.'
      ) {
        setPrediction(candidateData.prediction);
      }

      // Check if current user already gave a rating
      const myRating = (candidateData.hr_ratings || []).find(r => r.userId === localStorage.getItem('userId'));
      if (myRating) {
        setRating(myRating.rating);
        setRatingSuccess(true);
      } else if (candidateData.hr_rating) {
        setRating(candidateData.hr_rating);
        setRatingSuccess(false); // Can still add/adjust rating
      }

    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to load candidate');
      console.error('Error fetching candidate:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePrediction = async () => {
    try {
      setPredicting(true);
      const updatedCandidate = await candidateAPI.generatePrediction(id);
      
      if (updatedCandidate && updatedCandidate.prediction) {
          setPrediction(updatedCandidate.prediction);
          setCandidate(updatedCandidate); 
      } else {
          setError('Prediction generated but no data returned');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to generate prediction');
      console.error('Error generating prediction:', err);
    } finally {
      setPredicting(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this candidate?')) {
      try {
        await candidateAPI.deleteCandidate(id);
        navigate('/');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to delete candidate');
      }
    }
  };

  const submitRating = async (selectedRating) => {
    setIsRatingSubmitting(true);
    try {
        const updatedCandidate = await candidateAPI.rateCandidate(id, selectedRating);
        setCandidate(updatedCandidate);
        setRating(selectedRating);
        setRatingSuccess(true);
        if (updatedCandidate.prediction) {
          setPrediction(updatedCandidate.prediction);
        }
        if (updatedCandidate.recalculation?.code === 'NO_ELIGIBLE_CANDIDATES') {
          alert(updatedCandidate.recalculation.message);
        }
    } catch (err) {
        console.error("Rating failed", err);
        const response = err.response?.data;
        if (response?.code === 'PREDICTION_RECALCULATION_FAILED') {
          await fetchCandidate();
        }
        alert(response?.error || "Failed to submit rating.");
    } finally {
        setIsRatingSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="app-page flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-primary-600 animate-spin mx-auto mb-4" />
          <p className="text-slate-600">Loading candidate details...</p>
        </div>
      </div>
    );
  }

  if (error || !candidate) {
    return (
      <div className="app-page flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <GlowCard className="max-w-md text-center p-8">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-900 mb-2">
            Error Loading Candidate
          </h2>
          <p className="text-slate-600 mb-4">{error || 'Candidate not found'}</p>
          <button onClick={() => navigate('/')} className="btn-primary">
            Back to Dashboard
          </button>
        </GlowCard>
      </div>
    );
  }

  // Handle blind review fields
  const name = blindMode ? `Candidate #${candidate._id.slice(-5).toUpperCase()}` : (candidate.name || 'Unknown Candidate');
  const email = blindMode ? '[Email Hidden]' : candidate.email;
  const summary = blindMode ? 'Summary hidden in blind review mode.' : candidate.summary;
  const resumeText = blindMode ? 'Resume raw content hidden in blind review mode.' : candidate.resume_text;

  // Split matches vs gaps in explainability
  const matches = (prediction?.explainability || []).filter(e => e.type === 'match' || e.type === 'bonus');
  const gaps = (prediction?.explainability || []).filter(e => e.type === 'mismatch' || e.type === 'penalty');

  const expYears = candidate.years_experience !== undefined ? candidate.years_experience : (candidate.experience_years || 0);
  const pipelineStatus = candidate.pipelineStatus || 'New';
  const pipelineStatusTone = {
    New: 'border-slate-200 bg-slate-50 text-slate-600',
    Pending: 'border-slate-200 bg-slate-50 text-slate-600',
    Screening: 'border-sky-200 bg-sky-50 text-sky-700',
    Interview: 'border-violet-200 bg-violet-50 text-violet-700',
    Shortlisted: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    Offer: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    Rejected: 'border-rose-200 bg-rose-50 text-rose-700'
  }[pipelineStatus] || 'border-slate-200 bg-slate-50 text-slate-600';

  return (
    <div className="app-page space-y-5">
      
      {/* Navigation & Actions Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <button
          onClick={() => navigate('/')}
          className="btn-secondary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to dashboard</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Blind toggle */}
          <button 
            onClick={() => setBlindMode(!blindMode)}
            className={`btn-secondary px-3 ${blindMode ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100' : ''}`}
            aria-pressed={blindMode}
          >
            {blindMode ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            <span>{blindMode ? 'Blind Review On' : 'Blind Review'}</span>
          </button>
          
          <button
            onClick={handleDelete}
            className="btn-danger min-h-9 px-3"
            title="Delete Candidate"
            aria-label="Delete candidate"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Candidate identity card */}
      <section className="surface-card candidate-profile-header p-5 sm:p-7">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
          <div className="min-w-0">
            <p className="section-kicker">Candidate profile</p>
            <h1 className="mt-1 break-words text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{name}</h1>
            <p className="mt-1 break-all text-sm text-slate-500">{email}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={`status-pill ${
              candidate.resumeValidated === true
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}>
              {candidate.resumeValidated === true ? 'Verified resume' : 'Unverified resume'}
            </span>
            <span className={`status-pill ${pipelineStatusTone}`}>
              {pipelineStatus}
            </span>
          </div>
        </div>

        {candidate.resumeValidated !== true && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            This legacy resume is unverified and is not scored or ranked. To revalidate it, upload the original PDF as a new candidate; review the new record, then delete this legacy record if appropriate.
          </div>
        )}

        {candidate.prediction?.disqualified && (
          <div className="mt-5 flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <span className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
              Candidate Disqualified
            </span>
            <p className="text-xs leading-5 text-rose-700">
              This candidate is missing one or more required "Must-have" skills:
            </p>
            <p className="w-fit rounded-md border border-rose-200 bg-white/70 px-2.5 py-1 font-mono text-xs text-rose-800">
              {candidate.prediction.missingMustHaves?.join(', ') || 'None'}
            </p>
          </div>
        )}
        
        {/* Status flags */}
        <div className="mt-4 flex flex-wrap gap-2">
          {candidate.prediction?.duplicateFound && (
            <div className="status-pill border-amber-200 bg-amber-50 text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Duplicate Record Detected
            </div>
          )}
          {candidate.prediction?.authenticityFlag && (
            <div className="status-pill border-rose-200 bg-rose-50 text-rose-800">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Keyword-Stuffing Anomaly Flag
            </div>
          )}
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,1fr)]">
        
        {/* Left Column (Information & Evidence) */}
        <div className="min-w-0 space-y-5">
          
          {/* Quick Overview */}
          <GlowCard className="p-5 sm:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-950">
              <Briefcase className="h-4 w-4 text-primary-600" aria-hidden="true" />
              Profile Breakdown
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">Experience</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-950">{expYears} years</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">Degree</p>
                <p className="mt-1 break-words text-base font-semibold text-slate-950">{candidate.education_degree || 'Not specified'}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">Field of study</p>
                <p className="mt-1 break-words text-base font-semibold text-slate-950">{candidate.education_field || 'Not specified'}</p>
              </div>
            </div>
          </GlowCard>

          {/* Professional Summary */}
          {summary && (
            <GlowCard className="p-5 sm:p-6">
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-950">
                <FileText className="h-4 w-4 text-primary-600" aria-hidden="true" />
                Professional Summary
              </h2>
              <p className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-6 text-slate-700">
                {summary}
              </p>
            </GlowCard>
          )}

          {/* Skills Verification Evidence table */}
          {prediction?.skillEvidence && prediction.skillEvidence.length > 0 && (
            <GlowCard className="ai-evidence-card p-5 sm:p-6">
              <h2 className="mb-2 flex items-center gap-2 text-base font-semibold text-slate-950">
                <FileCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Skills Authenticity & Evidence
              </h2>
              <p className="mb-4 text-xs leading-5 text-slate-500">
                Direct quotes parsed from the candidate's resume to verify keyword legitimacy and prevent gaming.
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="w-1/4 p-3 font-semibold text-slate-700">Skill tag</th>
                      <th className="w-3/4 p-3 font-semibold text-slate-700">Verifiable evidence quote</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prediction.skillEvidence.map((item, idx) => (
                      <tr key={idx} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70">
                        <td className="p-3 font-semibold capitalize text-primary-700">{item.tag}</td>
                        <td className="p-3 leading-5 text-slate-600">{item.quote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlowCard>
          )}

          {/* Resume Raw Text */}
          {resumeText && (
            <GlowCard className="p-5 sm:p-6">
              <h2 className="mb-3 text-base font-semibold text-slate-950">Resume original content</h2>
              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">
                {resumeText}
              </div>
            </GlowCard>
          )}
        </div>

        {/* Right Column (Scoring & Interactive Tuning) */}
        <div className="min-w-0 space-y-5">
          
          {/* Collaborative Feedback & Rating */}
          <GlowCard className="p-5 sm:p-6">
             <h3 className="mb-2 flex items-center gap-2 text-base font-semibold text-slate-950">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                Collaborative Ratings
             </h3>
             <p className="mb-4 text-xs leading-5 text-slate-500">
                Submit a rating (1-10) to update the aggregate score. This will incrementally tune matching weights.
             </p>

             {candidate.resumeValidated === true ? (
               <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                 <div className="flex flex-wrap justify-center gap-1" onMouseLeave={() => setHoverRating(0)}>
                   {[...Array(10)].map((_, i) => {
                     const starValue = i + 1;
                     return (
                       <button
                         key={i}
                         type="button"
                         onClick={() => submitRating(starValue)}
                         onMouseEnter={() => setHoverRating(starValue)}
                         disabled={isRatingSubmitting}
                         className="rounded-md p-1 transition-colors hover:bg-white disabled:cursor-not-allowed"
                         aria-label={`Rate candidate ${starValue} out of 10`}
                       >
                         <Star
                           className={`h-5 w-5 ${
                             starValue <= (hoverRating || rating)
                               ? 'text-yellow-400 fill-yellow-400'
                               : 'text-slate-300'
                           }`}
                         />
                       </button>
                     );
                   })}
                 </div>
                 <div className="text-xs font-semibold text-primary-700" aria-live="polite">
                   {hoverRating > 0 ? `Rate candidate: ${hoverRating} / 10` : (rating > 0 ? `Your rating: ${rating}/10` : 'Select stars to submit')}
                 </div>
                 {isRatingSubmitting && (
                   <p className="text-xs text-slate-500" role="status">Saving rating and recalculating verified candidate scores...</p>
                 )}
               </div>
             ) : (
               <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Ratings and score recalibration are unavailable until this resume is revalidated.</p>
             )}

             {/* Reviewer agreement list */}
             {candidate.hr_ratings && candidate.hr_ratings.length > 0 && (
               <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                 <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Reviewer breakdown</h4>
                 {candidate.hr_ratings.map((reviewer, idx) => (
                   <div key={idx} className="flex items-center justify-between gap-3 text-xs">
                     <span className="truncate font-medium text-slate-600">{reviewer.reviewerName}</span>
                     <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold tabular-nums text-slate-800">
                       {reviewer.rating}/10
                     </span>
                   </div>
                 ))}
               </div>
             )}
          </GlowCard>

          {/* AI Prediction & Radar Chart */}
          {!prediction ? (
            <GlowCard className="p-6 text-center">
              <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-primary-50 text-primary-700">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-slate-950">
                Candidate scoring
              </h3>
              <p className="mb-5 mt-2 text-sm leading-6 text-slate-500">
                Analyze this candidate's profile credentials against the active job config metrics.
              </p>
              {candidate.resumeValidated === true ? <button
                onClick={handleGeneratePrediction}
                disabled={predicting}
                className="btn-primary w-full"
              >
                {predicting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Analyzing Profile...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Analyze Profile</span>
                  </>
                )}
              </button> : (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Re-upload the original resume PDF as a new candidate to validate it before scoring.</p>
              )}
            </GlowCard>
          ) : (
            <div className="space-y-6">
              {/* Radar Chart */}
              <AnalyticsChart prediction={prediction} />
              
              {/* Explainability Matches Panel */}
              {prediction.explainability && prediction.explainability.length > 0 && (
                <GlowCard className="p-5 sm:p-6">
                  <h4 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <FileText className="h-4 w-4 text-primary-600" aria-hidden="true" />
                    Why This Score
                  </h4>
                  
                  <div className="space-y-4">
                    {/* Strong Matches */}
                    {matches.length > 0 && (
                      <div className="space-y-2">
                        <div className="status-pill border-emerald-200 bg-emerald-50 text-emerald-700">
                          Matches & Bonuses
                        </div>
                        {matches.map((item, idx) => (
                          <div key={idx} className="flex items-start justify-between gap-3 rounded-lg border border-emerald-100 bg-emerald-50/40 p-3 text-xs">
                            <span className="flex items-center gap-1.5 font-medium text-slate-700">
                              <Plus className="h-3.5 w-3.5 flex-shrink-0 text-emerald-600" aria-hidden="true" />
                              {item.tag}
                            </span>
                            <span className="font-semibold tabular-nums text-emerald-700">+{item.scoreEffect}%</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Gap Mismatches */}
                    {gaps.length > 0 && (
                      <div className="space-y-2">
                        <div className="status-pill border-rose-200 bg-rose-50 text-rose-700">
                          Gaps & Adjustments
                        </div>
                        {gaps.map((item, idx) => (
                          <div key={idx} className="flex items-start justify-between gap-3 rounded-lg border border-rose-100 bg-rose-50/40 p-3 text-xs">
                            <span className="flex items-center gap-1.5 font-medium text-slate-700">
                              <Minus className="h-3.5 w-3.5 flex-shrink-0 text-rose-600" aria-hidden="true" />
                              {item.tag}
                            </span>
                            <span className="font-semibold tabular-nums text-rose-700">{item.scoreEffect}%</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </GlowCard>
              )}
              
              {/* Analysis Text Card */}
              {prediction.analysis && (
                  <GlowCard className="ai-insight-card border-l-4 border-l-primary-500 p-5">
                      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <FileText className="h-4 w-4 text-primary-600" aria-hidden="true" />
                          AI Insights Summary
                      </h4>
                      <p className="text-sm leading-6 text-slate-600">
                          {prediction.analysis}
                      </p>
                  </GlowCard>
              )}
              
              {/* Re-run button */}
              <button 
                  onClick={handleGeneratePrediction}
                  disabled={predicting}
                  className="btn-secondary w-full"
              >
                  {predicting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/> : <Sparkles className="h-4 w-4" aria-hidden="true"/>}
                  Regenerate Prediction
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CandidateDetails;