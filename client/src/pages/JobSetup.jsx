import React, { useState, useEffect } from 'react';
import { Upload, Sliders, AlertCircle, FileText, Briefcase, Loader2, CheckCircle2, Plus, X, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { candidateAPI } from '../services/api';
import GlowCard from '../components/ui/GlowCard';

const JobSetup = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [activeConfig, setActiveConfig] = useState(null);
  
  // Custom skills builder state
  const [newSkillTag, setNewSkillTag] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('Tool');
  const [newSkillImportance, setNewSkillImportance] = useState('Important');

  const [formData, setFormData] = useState({
    jobTitle: '',
    minExperience: 0,
    targetDegree: 'None',
    targetField: '',
    experienceWeight: 40,
    skillsWeight: 40,
    educationWeight: 20,
    manualSkills: [], // items are { tag, category, importance, source }
  });

  const [benchmarkFiles, setBenchmarkFiles] = useState([]);

  useEffect(() => {
    const loadActiveConfig = async () => {
      try {
        const config = await candidateAPI.getActiveJobConfig();
        if (config) {
          setActiveConfig(config);
        }
      } catch (err) {
        console.error("Failed to load active job config:", err);
      }
    };
    loadActiveConfig();
  }, []);

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 12) {
      alert("Maximum 12 files allowed. Please select fewer files.");
      return;
    }
    setBenchmarkFiles(files);
  };

  const handleParseBenchmarks = async () => {
    if (benchmarkFiles.length === 0) {
      setStep(3);
      return;
    }
    setLoading(true);
    setLoadingMessage("Analyzing benchmark resumes to construct base criteria...");
    try {
      const payload = new FormData();
      benchmarkFiles.forEach(file => {
        payload.append('benchmark_resumes', file);
      });
      const data = await candidateAPI.parseBenchmarks(payload);
      
      setFormData(prev => {
        const existingTags = prev.manualSkills.map(s => s.tag.toLowerCase().trim());
        const benchmarkSkills = (data.skills || [])
          .filter(s => !existingTags.includes(s.tag.toLowerCase().trim()))
          .map(s => ({
            tag: s.tag,
            category: s.category || 'Tool',
            importance: s.importance || 'Important',
            weight: s.weight || 50,
            source: 'benchmark'
          }));

        return {
          ...prev,
          minExperience: data.avgYearsExperience ?? prev.minExperience,
          targetDegree: data.educationDegreeTarget || prev.targetDegree,
          targetField: data.educationFieldTarget || prev.targetField,
          manualSkills: [...prev.manualSkills, ...benchmarkSkills],
          goldStandardBenchmark: {
            avgYearsExperience: data.avgYearsExperience,
            topSkills: (data.skills || []).map(s => s.tag),
            educationDegreeTarget: data.educationDegreeTarget || 'None',
            educationFieldTarget: data.educationFieldTarget || ''
          }
        };
      });
      setStep(3);
    } catch (err) {
      console.error("Benchmark analysis failed.", err);
      alert(err.response?.data?.error || "Gold Standard resumes could not be processed. Please verify the selected files or try again.");
      if (err.response?.status !== 400) setStep(3);
    } finally {
      setLoading(false);
    }
  };

  const handleAddSkill = () => {
    if (!newSkillTag.trim()) return;
    const tag = newSkillTag.toLowerCase().trim();
    
    if (formData.manualSkills.some(s => s.tag.toLowerCase().trim() === tag)) {
      alert("This skill tag already exists in the criteria list.");
      return;
    }

    setFormData(prev => ({
      ...prev,
      manualSkills: [
        ...prev.manualSkills,
        {
          tag: newSkillTag.trim(),
          category: newSkillCategory,
          importance: newSkillImportance,
          source: 'manual'
        }
      ]
    }));
    setNewSkillTag('');
  };

  const handleRemoveSkill = (indexToRemove) => {
    setFormData(prev => ({
      ...prev,
      manualSkills: prev.manualSkills.filter((_, idx) => idx !== indexToRemove)
    }));
  };

  const handleRollback = async () => {
    if (!window.confirm("Are you sure you want to rollback to the previous weight configurations?")) return;
    setLoading(true);
    setLoadingMessage("Rolling back configuration and recalculating verified candidate scores...");
    try {
      const result = await candidateAPI.rollbackJobConfig();
      if (result.recalculation?.code === 'NO_ELIGIBLE_CANDIDATES') {
        alert(result.recalculation.message);
      } else {
        alert("Configuration rolled back and verified candidate scores recalculated successfully.");
      }
      navigate('/');
    } catch (err) {
      const response = err.response?.data;
      if (response?.code === 'PREDICTION_RECALCULATION_FAILED') {
        alert(response.error || 'Configuration was rolled back, but some candidate scores could not be recalculated.');
        navigate('/');
      } else {
        alert("Rollback failed: " + (response?.error || err.message));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!formData.jobTitle) {
        alert("Please enter a Job Title.");
        setStep(1);
        return;
    }

    setLoading(true);
    setLoadingMessage("Saving job configuration and recalculating verified candidate scores...");

    try {
        const result = await candidateAPI.createJobConfig(formData);
        if (result.recalculation?.code === 'NO_ELIGIBLE_CANDIDATES') {
          alert(result.recalculation.message);
        }
        navigate('/'); 

    } catch (err) {
        console.error('Job config submission failed:', err);
        const response = err.response?.data;
        if (response?.code === 'PREDICTION_RECALCULATION_FAILED') {
          alert(response.error || 'Job configuration was saved, but some candidate scores could not be recalculated.');
          navigate('/');
        } else {
          alert("Failed to save job configuration: " + (response?.error || err.message));
          setLoading(false);
        }
    }
  };

  return (
    <div className="app-page relative max-w-5xl">
      
      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 z-50 flex h-full min-h-[500px] flex-col items-center justify-center rounded-2xl bg-white/85 p-4 backdrop-blur-sm" role="status">
             <div className="surface-card flex max-w-sm flex-col items-center p-7 text-center shadow-lg">
                <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-primary-50 text-primary-700">
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold text-slate-950">Setting up your job</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">{loadingMessage}</p>
             </div>
        </div>
      )}

      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="section-kicker">Hiring setup</p>
          <h1 className="page-title mt-1 flex items-center gap-2">
              <Briefcase className="h-6 w-6 text-primary-600" aria-hidden="true" />
              Job configuration
          </h1>
          <p className="page-description">
              Define role requirements, establish scoring weights, and optionally use benchmark resumes.
          </p>
        </div>
        {activeConfig && activeConfig.versionHistory && activeConfig.versionHistory.length > 0 && (
          <button 
            onClick={handleRollback}
            className="btn-secondary"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Rollback Configuration
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Navigation Sidebar */}
        <div className="grid grid-cols-3 gap-2 lg:flex lg:flex-col lg:gap-3">
            <StepIndicator number={1} title="Job Details" current={step} />
            <StepIndicator number={2} title="Gold Standard" current={step} />
            <StepIndicator number={3} title="Criteria Builder" current={step} />
        </div>

        {/* Main Form Content */}
        <div className="min-w-0">
            <GlowCard className="min-h-[500px] p-5 sm:p-7">
                
                {/* STEP 1: Job Details */}
                {step === 1 && (
                    <div className="space-y-6">
                        <div className="border-b border-slate-100 pb-4">
                            <p className="section-kicker">Step 1 · role details</p>
                            <h2 className="mt-1 text-lg font-semibold text-slate-950">Job basics</h2>
                            <p className="mt-1 text-sm text-slate-500">Define the role you are hiring for.</p>
                        </div>
                        
                        <div>
                            <label htmlFor="job-title" className="mb-1.5 block text-sm font-medium text-slate-700">Job title</label>
                            <input 
                                id="job-title"
                                type="text" 
                                className="field-control"
                                placeholder="e.g. Senior Backend Engineer"
                                value={formData.jobTitle}
                                onChange={(e) => setFormData({...formData, jobTitle: e.target.value})}
                                autoFocus
                            />
                        </div>

                        <div className="pt-4">
                            <button 
                                onClick={() => formData.jobTitle ? setStep(2) : alert("Please enter a job title")} 
                                className="btn-primary w-full flex justify-center items-center gap-2"
                            >
                                Next: Benchmark Data
                            </button>
                        </div>
                    </div>
                )}

                {/* STEP 2: Gold Standard Benchmark */}
                {step === 2 && (
                    <div className="space-y-6">
                        <div className="border-b border-slate-100 pb-4">
                            <p className="section-kicker">Step 2 · optional</p>
                            <h2 className="mt-1 text-lg font-semibold text-slate-950">Gold standard benchmarks</h2>
                            <p className="mt-1 text-sm leading-5 text-slate-500">Upload benchmark resumes to help seed criteria and extract role profiles.</p>
                        </div>

                        <div className="flex gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-sky-700" aria-hidden="true" />
                            <div className="text-sm leading-6 text-sky-900">
                                <strong>Optional profile extraction.</strong> The parser can identify experience patterns, degree credentials, and common skill tags from these files. You can skip this step and configure criteria manually.
                            </div>
                        </div>
                        
                        {/* THE UPLOAD BOX */}
                        <div className="relative">
                            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-7 text-center transition-colors hover:border-slate-400">
                                <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-white text-primary-600 shadow-sm ring-1 ring-slate-200">
                                  <Upload className="h-5 w-5" aria-hidden="true" />
                                </div>
                                <p className="text-sm font-semibold text-slate-800">Choose benchmark resumes</p>
                                <p className="mb-2 mt-1 text-xs text-slate-500">PDF files only · up to 12 files</p>
                                <input 
                                    type="file" 
                                    multiple 
                                    accept=".pdf" 
                                    onChange={handleFileChange} 
                                    aria-label="Choose benchmark PDF files"
                                    className="mx-auto block w-full max-w-xs cursor-pointer text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-700 file:shadow-sm"
                                />
                            </div>
                        </div>
                        
                        {/* File List */}
                        {benchmarkFiles.length > 0 && (
                            <div className="max-h-40 space-y-2 overflow-y-auto pr-2 custom-scrollbar">
                                <p className="mb-2 text-xs font-semibold text-slate-500">
                                    Selected Files ({benchmarkFiles.length})
                                </p>
                                {benchmarkFiles.map((file, idx) => (
                                    <div key={idx} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
                                        <div className="flex min-w-0 items-center">
                                            <FileText className="mr-2 h-4 w-4 flex-shrink-0 text-primary-600" aria-hidden="true" />
                                            <span className="truncate max-w-[200px]">{file.name}</span>
                                        </div>
                                        <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-emerald-600" aria-hidden="true" />
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex gap-3 pt-4 mt-auto">
                            <button onClick={() => setStep(1)} className="btn-secondary flex-1">Back</button>
                            <button onClick={handleParseBenchmarks} className="btn-primary flex-1">
                                {benchmarkFiles.length > 0 ? 'Analyze & Continue' : 'Skip & Configure Manually'}
                            </button>
                        </div>
                    </div>
                )}

                {/* STEP 3: Criteria tag builder */}
                {step === 3 && (
                    <div className="space-y-6">
                         <div className="border-b border-slate-100 pb-4">
                            <p className="section-kicker">Step 3 · ranking criteria</p>
                            <h2 className="mt-1 text-lg font-semibold text-slate-950">Criteria builder</h2>
                            <p className="mt-1 text-sm leading-5 text-slate-500">Set thresholds, scoring priorities, and required skill tags.</p>
                        </div>
                        
                        {/* Hard & Soft Filters Section */}
                        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                                <AlertCircle className="h-4 w-4 text-slate-500" aria-hidden="true" /> Education and experience thresholds
                            </h3>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label htmlFor="minimum-experience" className="mb-1.5 block text-sm font-medium text-slate-700">Minimum experience (years)</label>
                                <input 
                                    id="minimum-experience"
                                    type="number" 
                                    min="0"
                                    className="field-control"
                                    value={formData.minExperience}
                                    onChange={(e) => setFormData({...formData, minExperience: parseInt(e.target.value) || 0})}
                                />
                              </div>
                              <div>
                                <label htmlFor="target-degree" className="mb-1.5 block text-sm font-medium text-slate-700">Target degree</label>
                                <select 
                                    id="target-degree"
                                    className="field-control"
                                    value={formData.targetDegree}
                                    onChange={(e) => setFormData({...formData, targetDegree: e.target.value})}
                                >
                                    <option value="None">None (No degree required)</option>
                                    <option value="Associate">Associate Degree</option>
                                    <option value="Bachelors">Bachelors Degree</option>
                                    <option value="Masters">Masters Degree</option>
                                    <option value="PhD">PhD Doctor of Philosophy</option>
                                </select>
                              </div>
                            </div>

                            <div>
                                <label htmlFor="target-field" className="mb-1.5 block text-sm font-medium text-slate-700">Target field of study <span className="font-normal text-slate-400">(optional)</span></label>
                                <input 
                                    id="target-field"
                                    type="text" 
                                    placeholder="e.g. Computer Science"
                                    className="field-control"
                                    value={formData.targetField}
                                    onChange={(e) => setFormData({...formData, targetField: e.target.value})}
                                />
                            </div>
                        </div>

                        {/* Coarse weights sliders */}
                        <div className="space-y-4">
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                                <Sliders className="h-4 w-4 text-slate-500" aria-hidden="true" /> Core ranking weights
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <WeightSlider 
                                    label="Experience Weight" 
                                    value={formData.experienceWeight} 
                                    onChange={(val) => setFormData({...formData, experienceWeight: val})} 
                                />
                                <WeightSlider 
                                    label="Skills Match Weight" 
                                    value={formData.skillsWeight} 
                                    onChange={(val) => setFormData({...formData, skillsWeight: val})} 
                                />
                                <WeightSlider 
                                    label="Education Weight" 
                                    value={formData.educationWeight} 
                                    onChange={(val) => setFormData({...formData, educationWeight: val})} 
                                />
                            </div>
                        </div>

                        {/* Detailed Tag Builder Section */}
                        <div className="space-y-4 border-t border-slate-100 pt-5">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-800">
                                Candidate skill and trait tags
                            </h3>
                              <p className="mt-1 text-xs leading-5 text-slate-500">Mark mandatory skills separately from important and nice-to-have criteria.</p>
                            </div>
                            
                            {/* Skills Builder Add Box */}
                            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:flex-row">
                                <input 
                                    type="text"
                                    placeholder="Add skill tag, e.g. docker, communication..."
                                    className="field-control flex-1"
                                    value={newSkillTag}
                                    onChange={(e) => setNewSkillTag(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault() || handleAddSkill())}
                                />
                                <select 
                                    className="field-control sm:w-40"
                                    value={newSkillCategory}
                                    onChange={(e) => setNewSkillCategory(e.target.value)}
                                >
                                    <option value="Language">Language</option>
                                    <option value="Framework">Framework</option>
                                    <option value="Tool">Tool</option>
                                    <option value="Practice">Practice</option>
                                    <option value="Soft-Skill">Soft-Skill</option>
                                </select>
                                <select 
                                    className="field-control sm:w-40"
                                    value={newSkillImportance}
                                    onChange={(e) => setNewSkillImportance(e.target.value)}
                                >
                                    <option value="Must-have">Must-have</option>
                                    <option value="Important">Important</option>
                                    <option value="Nice-to-have">Nice-to-have</option>
                                </select>
                                <button 
                                    type="button" 
                                    onClick={handleAddSkill}
                                    className="btn-primary"
                                >
                                    <Plus className="w-4 h-4" />
                                    Add
                                </button>
                            </div>

                            {/* Tags list */}
                            <div className="flex max-h-60 flex-wrap gap-2 overflow-y-auto pr-1">
                                {formData.manualSkills.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-slate-300 px-4 py-5 text-sm text-slate-500">No skill tags configured. Add criteria manually or use benchmark resumes to pre-seed tags.</p>
                                ) : (
                                    formData.manualSkills.map((skill, index) => {
                                        const badgeColors = {
                                            'Must-have': 'bg-rose-50 text-rose-700 border-rose-200',
                                            'Important': 'bg-sky-50 text-sky-700 border-sky-200',
                                            'Nice-to-have': 'bg-slate-50 text-slate-600 border-slate-200'
                                        };

                                        return (
                                            <div 
                                                key={index} 
                                                className={`flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${badgeColors[skill.importance] || 'bg-slate-50 text-slate-700 border-slate-200'}`}
                                            >
                                                <span className="max-w-40 truncate">{skill.tag}</span>
                                                <span className="text-[10px] opacity-70">({skill.category})</span>
                                                <span className="rounded border border-inherit bg-white px-1.5 py-0.5 text-[10px]">
                                                    {skill.source === 'benchmark' ? 'AI' : 'HR'}
                                                </span>
                                                <button 
                                                    type="button" 
                                                    onClick={() => handleRemoveSkill(index)}
                                                    className="rounded-full p-1 transition-colors hover:bg-white"
                                                    aria-label={`Remove ${skill.tag}`}
                                                >
                                                    <X className="h-3 w-3" aria-hidden="true" />
                                                </button>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row">
                            <button onClick={() => setStep(2)} className="btn-secondary flex-1" disabled={loading}>Back</button>
                            <button 
                                onClick={handleSubmit} 
                                disabled={loading} 
                                className="btn-primary flex-1"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                        <span>Saving...</span>
                                    </>
                                ) : (
                                    'Save & Launch Job'
                                )}
                            </button>
                        </div>
                    </div>
                )}
            </GlowCard>
        </div>
      </div>
    </div>
  );
};

// Helper Components
const StepIndicator = ({ number, title, current }) => (
    <div className={`flex min-w-0 flex-col items-center gap-2 rounded-xl border p-2.5 text-center transition-colors sm:flex-row sm:text-left sm:gap-3 sm:p-3 ${current === number ? 'border-primary-200 bg-primary-50/70' : 'border-transparent bg-slate-50/70 lg:bg-transparent'}`}>
        <div className={`grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg text-sm font-semibold ${current === number ? 'bg-primary-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
            {number}
        </div>
        <span className={`min-w-0 text-xs font-semibold leading-tight sm:text-sm ${current === number ? 'text-primary-900' : 'text-slate-500'}`}>{title}</span>
    </div>
);

const WeightSlider = ({ label, value, onChange }) => (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <div className="mb-3 flex justify-between gap-2">
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <span className="text-sm font-semibold tabular-nums text-primary-700">{value}%</span>
        </div>
        <input 
            type="range" 
            min="0" max="100" 
            value={value} 
            aria-label={label}
            aria-valuetext={`${value}%`}
            onChange={(e) => onChange(parseInt(e.target.value))}
            className="w-full cursor-pointer accent-primary-600"
        />
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
          <div className="h-full rounded-full bg-primary-600" style={{ width: `${value}%` }} />
        </div>
    </div>
);

export default JobSetup;