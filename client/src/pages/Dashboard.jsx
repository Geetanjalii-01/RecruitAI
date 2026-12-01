import React, { useState, useEffect } from 'react';
import { 
  Users, Loader2, AlertCircle, RefreshCw, Trash2, Plus, Upload, 
  Settings, Briefcase, Save, X, GraduationCap, Grid, List, EyeOff, Eye, Download, Info, Search, ShieldAlert, CheckCircle, Sparkles
} from 'lucide-react';
import CandidateCard from '../components/CandidateCard';
import Leaderboard from '../components/Leaderboard';
import ResumeUploader from '../components/ResumeUploader'; 
import AboutSection from '../components/AboutSection'; 
import GlowCard from '../components/ui/GlowCard';
import { candidateAPI, userAPI } from '../services/api';
import { getRankedCsvCandidates, hasValidCandidateScore } from '../utils/candidateCsv';

const Dashboard = () => {
  const [candidates, setCandidates] = useState([]);
  const [jobConfig, setJobConfig] = useState(null);
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [resetting, setResetting] = useState(false);
  
  // View & Obfuscation Preferences
  const [viewMode, setViewMode] = useState('list'); // 'list' or 'board'
  const [blindMode, setBlindMode] = useState(false);
  
  // Search & Filtering State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [minScoreFilter, setMinScoreFilter] = useState(0);
  const [selectedTagFilter, setSelectedTagFilter] = useState('All');
  const [sortKey, setSortKey] = useState('score'); // 'score', 'exp', 'rating', 'date'

  // Modals State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  
  // Upgraded Job Setup Config Editing State
  const [editWeights, setEditWeights] = useState({
    experienceWeight: 40,
    skillsWeight: 40,
    educationWeight: 20,
    targetDegree: 'None',
    targetField: '',
    minExperience: 0,
    skillsList: []
  });
  const [savingWeights, setSavingWeights] = useState(false);
  const [leaderboardRefreshKey, setLeaderboardRefreshKey] = useState(0);

  const configConfigMinExperience = (configData) => {
    return configData.minExperience !== undefined ? configData.minExperience : (configData.hardFilters?.minExperience || 0);
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const [candidatesData, configData] = await Promise.all([
        candidateAPI.getAllCandidates(),
        candidateAPI.getActiveJobConfig()
      ]);

      setCandidates(candidatesData.candidates || candidatesData || []);
      
      if (configData) {
        setJobConfig(configData);
        setEditWeights({
          experienceWeight: configData.experienceWeight !== undefined ? configData.experienceWeight : 40,
          skillsWeight: configData.skillsWeight !== undefined ? configData.skillsWeight : 40,
          educationWeight: configData.educationWeight !== undefined ? configData.educationWeight : 20,
          targetDegree: configData.targetDegree || 'None',
          targetField: configData.targetField || '',
          minExperience: configConfigMinExperience(configData),
          skillsList: configData.skillsList || []
        });
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const handleResetJob = async () => {
    if (!window.confirm('This will delete ALL candidates and job settings permanently. Are you sure?')) {
      return;
    }

    setResetting(true);
    try {
      await userAPI.resetJob();
      setCandidates([]); 
      setJobConfig(null);
      alert("Job reset successfully.");
      window.location.reload();
    } catch (err) {
      alert("Failed to reset job.");
    } finally {
      setResetting(false);
    }
  };

  const handleSaveWeights = async () => {
    setSavingWeights(true);
    try {
        const updatedConfig = await candidateAPI.updateJobConfig(editWeights);
        setJobConfig(updatedConfig);
        setIsConfigModalOpen(false);
        await fetchDashboardData();
        setLeaderboardRefreshKey(key => key + 1);
        if (updatedConfig.recalculation?.code === 'NO_ELIGIBLE_CANDIDATES') {
          alert(updatedConfig.recalculation.message);
        } else {
          alert("Scoring model updated and verified candidate scores recalculated successfully.");
        }
    } catch (err) {
        const response = err.response?.data;
        if (response?.code === 'PREDICTION_RECALCULATION_FAILED') {
          setIsConfigModalOpen(false);
          await fetchDashboardData();
          setLeaderboardRefreshKey(key => key + 1);
          alert(response.error || 'Scoring weights were saved, but some candidate scores could not be recalculated.');
        } else {
          alert("Failed to update scoring model config: " + (response?.error || err.message));
        }
    } finally {
        setSavingWeights(false);
    }
  };

  const handleUpdatePipelineStatus = async (candidateId, newStatus) => {
    try {

      setCandidates(prev => prev.map(c => c._id === candidateId ? { ...c, pipelineStatus: newStatus } : c));
      await apiPatchStatus(candidateId, newStatus);
    } catch (err) {
      alert("Failed to update status");
      fetchDashboardData();
    }
  };

  const apiPatchStatus = async (candidateId, newStatus) => {
    const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/candidates/${candidateId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      },
      body: JSON.stringify({ status: newStatus })
    });
    if (!response.ok) throw new Error("API status patch failed");
    return response.json();
  };

  const handleExportCSV = () => {
    const exportCandidates = getRankedCsvCandidates(filteredCandidates);
    if (exportCandidates.length === 0) return;
    
    let csvContent = "Rank,Name,Email,Degree,Field,Experience (Yrs),Score,Rating,Status\n";
    exportCandidates.forEach((c, idx) => {
      const name = blindMode ? `Candidate #${c._id.slice(-5).toUpperCase()}` : c.name;
      const email = blindMode ? 'Hidden' : c.email;
      const degree = c.education_degree || 'Not specified';
      const field = c.education_field || '';
      const exp = c.years_experience !== undefined ? c.years_experience : (c.experience_years || 0);
      const score = c.prediction.success_score;
      const rating = c.hr_rating || 'N/A';
      const status = c.pipelineStatus || 'New';

      const rank = idx + 1;
      csvContent += `${rank},"${name}","${email}","${degree}","${field}",${exp},${score},${rating},${status}\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${jobConfig?.jobTitle || 'candidate'}_shortlist.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const allUniqueTags = Array.from(new Set(candidates.flatMap(c => c.skills || [])));


  const filteredCandidates = candidates.filter(candidate => {
    const matchesSearch = searchQuery.trim() === '' || 
      String(candidate.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(candidate.email || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'All' || (candidate.pipelineStatus || 'New') === statusFilter;

    const matchesScore = minScoreFilter === 0 ||
      (hasValidCandidateScore(candidate) && candidate.prediction.success_score >= minScoreFilter);

    const matchesTag = selectedTagFilter === 'All' || 
      (candidate.skills && candidate.skills.map(s => s.toLowerCase().trim()).includes(selectedTagFilter.toLowerCase().trim()));

    return matchesSearch && matchesStatus && matchesScore && matchesTag;
  }).sort((a, b) => {
    if (sortKey === 'score') {
      const validA = hasValidCandidateScore(a);
      const validB = hasValidCandidateScore(b);
      if (validA !== validB) return validA ? -1 : 1;
      if (validA) return b.prediction.success_score - a.prediction.success_score;
      return new Date(b.createdAt) - new Date(a.createdAt);
    } else if (sortKey === 'exp') {
      const expA = a.years_experience !== undefined ? a.years_experience : (a.experience_years || 0);
      const expB = b.years_experience !== undefined ? b.years_experience : (b.experience_years || 0);
      return expB - expA;
    } else if (sortKey === 'rating') {
      return (b.hr_rating || 0) - (a.hr_rating || 0);
    } else if (sortKey === 'date') {
      return new Date(b.createdAt) - new Date(a.createdAt);
    }
    return 0;
  });

  const visibleScoreRanks = new Map();
  if (sortKey === 'score') {
    filteredCandidates.forEach(candidate => {
      if (hasValidCandidateScore(candidate) && candidate.prediction?.disqualified !== true) {
        visibleScoreRanks.set(candidate._id, visibleScoreRanks.size + 1);
      }
    });
  }

  const getBiasMetrics = () => {
    const groups = { PhD: [], Masters: [], Bachelors: [], Associate: [], None: [] };
    
    candidates.forEach(c => {
      if (!hasValidCandidateScore(c)) return;
      const deg = c.education_degree || 'None';
      if (groups[deg] !== undefined) {
        groups[deg].push(c.prediction.success_score);
      } else {
        groups.None.push(c.prediction.success_score);
      }
    });

    return Object.entries(groups).map(([degree, scores]) => {
      const count = scores.length;
      const avg = count > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / count) : 0;
      return { degree, count, avg };
    });
  };

  const biasMetrics = getBiasMetrics();

  const verifiedCount = candidates.filter(candidate => candidate.resumeValidated === true).length;
  const scoredCount = candidates.filter(hasValidCandidateScore).length;
  const unverifiedCount = candidates.length - verifiedCount;

  const pipelineStatuses = ['New', 'Screening', 'Interview', 'Offer', 'Rejected'];

  return (
    <div className="app-page relative space-y-6">
      
      {/* --- HEADER SECTION --- */}
      <div className="dashboard-hero flex flex-col justify-between gap-6 p-5 sm:p-7 lg:flex-row lg:items-end">
        <div className="relative z-10">
          <p className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-700 shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
            RecruitAI · Talent intelligence
          </p>
          <h1 className="page-title mt-3 text-3xl sm:text-4xl">
            Candidate <span className="bg-gradient-to-r from-indigo-600 via-primary-600 to-violet-600 bg-clip-text text-transparent">dashboard</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Review candidates, compare role-related evidence, and manage your hiring pipeline.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {/* View Mode Toggle */}
          <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm" role="group" aria-label="Candidate view">
            <button
              onClick={() => setViewMode('list')}
              className={`grid h-8 w-9 place-items-center rounded-lg ${viewMode === 'list' ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
              title="List View"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
            <button 
              onClick={() => setViewMode('board')}
              className={`grid h-8 w-9 place-items-center rounded-lg ${viewMode === 'board' ? 'bg-primary-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50'}`}
              title="Kanban Board"
              aria-label="Board view"
              aria-pressed={viewMode === 'board'}
            >
              <Grid className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Blind review toggle */}
          <button 
            onClick={() => setBlindMode(!blindMode)}
            className={`btn-secondary px-3 ${blindMode ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100' : ''}`}
            title="Toggle Blind Review Mode (Mitigate Demographics/Pedigree Bias)"
            aria-pressed={blindMode}
          >
            {blindMode ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            <span>{blindMode ? 'Blind Mode On' : 'Blind Review'}</span>
          </button>

          {/* Export CSV button */}
          <button 
            onClick={handleExportCSV}
            disabled={filteredCandidates.length === 0}
            className="btn-secondary px-3"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>

          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Candidate
          </button>

          <button 
            onClick={handleResetJob}
            disabled={resetting}
            className="btn-danger"
          >
            {resetting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
            Reset Job
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: 'Total profiles', value: loading ? '—' : candidates.length, icon: Users, tone: 'bg-slate-100 text-slate-600' },
          { label: 'Verified resumes', value: loading ? '—' : verifiedCount, icon: CheckCircle, tone: 'bg-emerald-50 text-emerald-700' },
          { label: 'Scored candidates', value: loading ? '—' : scoredCount, icon: Briefcase, tone: 'bg-primary-50 text-primary-700' },
          { label: 'Unverified', value: loading ? '—' : unverifiedCount, icon: AlertCircle, tone: 'bg-amber-50 text-amber-700' }
        ].map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="stat-card">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <span className={`grid h-8 w-8 place-items-center rounded-lg ${tone}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-slate-950">{value}</p>
          </div>
        ))}
      </div>

      {/* --- ACTIVE Hiring Job profile card --- */}
      {jobConfig && (
        <GlowCard className="active-role-card p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                <div>
                    <div className="mb-2 flex items-center gap-2">
                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-50 text-primary-700">
                          <Briefcase className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="section-kicker">Active hiring role</span>
                    </div>
                    <h2 className="text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">{jobConfig.jobTitle}</h2>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="status-pill border-slate-200 bg-slate-50">
                            Min experience: <strong>{jobConfig.minExperience ?? 0} yrs</strong>
                        </span>
                        <span className="status-pill border-slate-200 bg-slate-50">
                            Target degree: <strong>{jobConfig.targetDegree || 'None'}</strong>
                        </span>
                        {jobConfig.targetField && (
                          <span className="status-pill border-slate-200 bg-slate-50">
                              Target field: <strong>{jobConfig.targetField}</strong>
                          </span>
                        )}
                        <span className="status-pill border-slate-200 bg-slate-50">
                            Criteria tags: <strong>{(jobConfig.skillsList || []).length}</strong>
                        </span>
                    </div>
                </div>

                <button 
                    onClick={() => setIsConfigModalOpen(true)}
                    className="btn-secondary"
                >
                    <Settings className="h-4 w-4" aria-hidden="true" />
                    Tune Scoring Model
                </button>
            </div>
        </GlowCard>
      )}

      {/* --- SEARCH & FILTERS PANEL --- */}
      <div className="surface-card grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-4">
          <div>
              <label htmlFor="candidate-search" className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Search className="h-3.5 w-3.5" aria-hidden="true" /> Search
              </label>
              <input 
                  id="candidate-search"
                  type="text" 
                  className="field-control"
                  placeholder="Search name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
              />
          </div>
          <div>
              <label htmlFor="status-filter" className="mb-2 block text-xs font-semibold text-slate-600">Pipeline status</label>
              <select
                  id="status-filter"
                  className="field-control"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
              >
                  <option value="All">All Statuses</option>
                  <option value="New">New</option>
                  <option value="Screening">Screening</option>
                  <option value="Interview">Interview</option>
                  <option value="Offer">Offer</option>
                  <option value="Rejected">Rejected</option>
              </select>
          </div>
          <div>
              <label htmlFor="skill-filter" className="mb-2 block text-xs font-semibold text-slate-600">Skill tag</label>
              <select
                  id="skill-filter"
                  className="field-control"
                  value={selectedTagFilter}
                  onChange={(e) => setSelectedTagFilter(e.target.value)}
              >
                  <option value="All">All Skills</option>
                  {allUniqueTags.map((tag, idx) => (
                    <option key={idx} value={tag}>{tag}</option>
                  ))}
              </select>
          </div>
          <div>
              <label htmlFor="sort-candidates" className="mb-2 block text-xs font-semibold text-slate-600">Sort candidates by</label>
              <select
                  id="sort-candidates"
                  className="field-control"
                  value={sortKey}
                  onChange={(e) => setSortKey(e.target.value)}
              >
                  <option value="score">Rank: Success Score</option>
                  <option value="exp">Experience Years</option>
                  <option value="rating">Average rating (1-10)</option>
                  <option value="date">Date Uploaded</option>
              </select>
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between xl:col-span-4">
              <div className="flex w-full max-w-lg items-center gap-3">
                <label htmlFor="minimum-score" className="whitespace-nowrap text-xs font-medium text-slate-600">Minimum score <strong className="text-slate-900">{minScoreFilter}%</strong></label>
                <input 
                  id="minimum-score"
                  type="range" min="0" max="100" 
                  className="w-full cursor-pointer accent-primary-600"
                  value={minScoreFilter} 
                  aria-valuetext={`${minScoreFilter} percent`}
                  onChange={(e) => setMinScoreFilter(parseInt(e.target.value))}
                />
              </div>
              <button 
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('All');
                  setMinScoreFilter(0);
                  setSelectedTagFilter('All');
                  setSortKey('score');
                }}
                className="self-start text-sm font-semibold text-primary-700 hover:text-primary-800 hover:underline sm:self-auto"
              >
                Clear Filters
              </button>
          </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4">
        
        {/* Main Content Pane */}
        <div className="min-w-0 xl:col-span-3">
          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
            </div>
          )}

          {loading && candidates.length === 0 ? (
            <div className="surface-card flex min-h-64 flex-col items-center justify-center p-8 text-center" role="status">
              <Loader2 className="h-7 w-7 animate-spin text-primary-600" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-700">Loading your candidate workspace...</p>
              <p className="mt-1 text-xs text-slate-500">Fetching candidate profiles and active job criteria.</p>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="surface-card flex min-h-64 flex-col items-center justify-center p-7 text-center sm:p-10">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-slate-100 text-slate-500">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-950">
                {candidates.length === 0 ? 'No candidate profiles yet' : 'No matching candidates'}
              </h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                {candidates.length === 0
                  ? 'Upload a resume to add a candidate to this hiring workspace.'
                  : 'Try adjusting the search or filters to see more profiles.'}
              </p>
              {candidates.length === 0 ? (
                <button
                  onClick={() => setIsUploadModalOpen(true)}
                  className="btn-primary mt-5"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Upload resume
                </button>
              ) : (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('All');
                    setMinScoreFilter(0);
                    setSelectedTagFilter('All');
                    setSortKey('score');
                  }}
                  className="btn-secondary mt-5"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : viewMode === 'list' ? (
            // LIST VIEW
            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
              {filteredCandidates.map((candidate) => (
                <CandidateCard
                  key={candidate._id}
                  candidate={candidate}
                  blindMode={blindMode}
                  rank={visibleScoreRanks.get(candidate._id)}
                />
              ))}
            </div>
          ) : (
            // KANBAN PIPELINE BOARD VIEW
            <div className="flex min-h-[500px] gap-3 overflow-x-auto pb-4 custom-scrollbar">
              {pipelineStatuses.map(status => {
                const candidatesInStatus = filteredCandidates.filter(c => (c.pipelineStatus || 'New') === status);
                return (
                  <div key={status} className="flex w-72 flex-shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-800">{status}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 ring-1 ring-slate-200">
                        {candidatesInStatus.length}
                      </span>
                    </div>
                    <div className="space-y-3 flex-1 overflow-y-auto max-h-[600px] pr-1">
                      {candidatesInStatus.map(candidate => (
                        <div key={candidate._id} className="relative rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md">
                          <h5 className="mb-1 truncate text-sm font-semibold text-slate-900">
                            {blindMode ? `Candidate #${candidate._id.slice(-5).toUpperCase()}` : candidate.name}
                          </h5>
                          <div className="flex items-center justify-between mb-3">
                            <span className={`status-pill ${hasValidCandidateScore(candidate) ? 'border-primary-100 bg-primary-50 text-primary-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                              {hasValidCandidateScore(candidate)
                                ? `Score: ${candidate.prediction.success_score}%`
                                : candidate.resumeValidated === true ? 'Not scored' : 'Unverified'}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500">
                              Exp: {candidate.years_experience !== undefined ? candidate.years_experience : (candidate.experience_years || 0)} yrs
                            </span>
                          </div>
                          
                          {/* Pipeline status drop selectors */}
                          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
                            <select
                              value={status}
                              onChange={(e) => handleUpdatePipelineStatus(candidate._id, e.target.value)}
                              className="field-control min-h-8 py-1 text-xs"
                            >
                              {pipelineStatuses.map(s => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sidebar Panel */}
        <div className="min-w-0 space-y-5 xl:col-span-1">
          <Leaderboard refreshKey={leaderboardRefreshKey} />
          
          {/* Bias Audit Log (Legally Defensive Hiring Audit) */}
          <GlowCard className="p-5">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-primary-600" aria-hidden="true" />
              Adverse Impact Audit Log
            </h4>
            <p className="mb-4 text-xs leading-5 text-slate-500">
              Compare average scores across degree categories. This summary is descriptive and is not a compliance determination.
            </p>
            <div className="space-y-3">
              {biasMetrics.map(item => (
                <div key={item.degree} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs last:border-0 last:pb-0">
                  <span className="font-medium text-slate-700">{item.degree}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500">{item.count}</span>
                    <span className="rounded-md border border-primary-100 bg-primary-50 px-2 py-1 font-semibold tabular-nums text-primary-700">
                      Avg: {item.avg}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </GlowCard>

          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
            <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold text-sky-900"><Info className="h-4 w-4" aria-hidden="true" /> Review tip</h4>
            <p className="text-xs leading-5 text-sky-800">
              Blind Review hides selected identity details in candidate views. Ratings can help calibrate the scoring model.
            </p>
          </div>
        </div>
      </div>

      {/* About Section */}
      <AboutSection />

      {/* --- MODALS --- */}
      <ResumeUploader 
        isOpen={isUploadModalOpen} 
        onClose={() => setIsUploadModalOpen(false)} 
      />

      {/* 2. Upgraded Config Tuning Modal */}
      {isConfigModalOpen && (
        <div className="modal-overlay">
            <div className="modal-panel max-w-2xl" role="dialog" aria-modal="true" aria-labelledby="tuning-modal-title">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
                    <div>
                      <p className="section-kicker">Scoring configuration</p>
                      <h3 id="tuning-modal-title" className="mt-1 flex items-center gap-2 text-lg font-semibold text-slate-950">
                        <Settings className="h-4 w-4 text-primary-600" aria-hidden="true" />
                        Tune Scoring Model Settings
                      </h3>
                    </div>
                    <button onClick={() => setIsConfigModalOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close scoring settings">
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
                
                <div className="max-h-[min(70vh,620px)] space-y-6 overflow-y-auto p-5 custom-scrollbar sm:p-6">
                    <p className="text-sm leading-6 text-slate-500">
                        Modify high-level priorities and target values. Individual tag weights will recalibrate incrementally as you rate candidates.
                    </p>
                    
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="tuning-degree" className="mb-1.5 block text-sm font-medium text-slate-700">Target degree</label>
                        <select 
                            id="tuning-degree"
                            className="field-control"
                            value={editWeights.targetDegree}
                            onChange={(e) => setEditWeights({...editWeights, targetDegree: e.target.value})}
                        >
                            <option value="None">None</option>
                            <option value="Associate">Associate</option>
                            <option value="Bachelors">Bachelors</option>
                            <option value="Masters">Masters</option>
                            <option value="PhD">PhD</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="tuning-field" className="mb-1.5 block text-sm font-medium text-slate-700">Target field of study</label>
                        <input 
                            id="tuning-field"
                            type="text" 
                            className="field-control"
                            value={editWeights.targetField}
                            onChange={(e) => setEditWeights({...editWeights, targetField: e.target.value})}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {[
                        { key: 'experienceWeight', label: 'Experience' },
                        { key: 'skillsWeight', label: 'Skills' },
                        { key: 'educationWeight', label: 'Education' }
                      ].map(({ key, label }) => (
                        <div key={key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <label htmlFor={`weight-${key}`} className="text-sm font-medium text-slate-700">{label}</label>
                            <span className="text-sm font-semibold tabular-nums text-primary-700">{editWeights[key]}%</span>
                          </div>
                          <input
                            id={`weight-${key}`}
                            type="range"
                            min="0"
                            max="100"
                            step="5"
                            value={editWeights[key]}
                            onChange={(e) => setEditWeights({ ...editWeights, [key]: parseInt(e.target.value) })}
                            className="w-full cursor-pointer accent-primary-600"
                          />
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                            <div className="h-full rounded-full bg-primary-600 transition-[width]" style={{ width: `${editWeights[key]}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Calibrated skill weights summary */}
                    <div className="border-t border-slate-100 pt-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">Skill criteria weights</p>
                          <p className="mt-0.5 text-xs text-slate-500">Configured skills and their current calibration.</p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="status-pill border-rose-200 bg-rose-50 text-rose-700">Must-have</span>
                          <span className="status-pill border-sky-200 bg-sky-50 text-sky-700">Important</span>
                        </div>
                      </div>
                      <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                        {editWeights.skillsList.map((skill, index) => (
                          <div key={index} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
                            <div className="min-w-0">
                              <span className="text-sm font-medium text-slate-800">{skill.tag}</span>
                              <span className={`ml-2 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                skill.importance === 'Must-have'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : skill.importance === 'Important'
                                    ? 'border-sky-200 bg-sky-50 text-sky-700'
                                    : 'border-slate-200 bg-slate-50 text-slate-600'
                              }`}>{skill.importance}</span>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                              <label htmlFor={`skill-weight-${index}`} className="font-medium text-slate-500">Weight</label>
                              <input 
                                id={`skill-weight-${index}`}
                                type="number" 
                                min="10" max="100"
                                className="field-control w-20 text-center tabular-nums"
                                value={skill.weight}
                                onChange={(e) => {
                                  const updatedList = [...editWeights.skillsList];
                                  updatedList[index].weight = parseInt(e.target.value) || 10;
                                  setEditWeights({...editWeights, skillsList: updatedList});
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 p-4 sm:flex-row">
                    <button onClick={() => setIsConfigModalOpen(false)} className="btn-secondary flex-1">Cancel</button>
                    <button 
                        onClick={handleSaveWeights} 
                        disabled={savingWeights}
                        className="btn-primary flex-1"
                    >
                        {savingWeights ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                        {savingWeights ? 'Saving & recalculating...' : 'Save Changes'}
                    </button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
};

export default Dashboard;