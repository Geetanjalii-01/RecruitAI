import React, { useState, useRef } from 'react';
import { X, Upload, FileText, Loader2, CheckCircle, AlertCircle, RefreshCw, Trash2 } from 'lucide-react';
import { candidateAPI } from '../services/api';

const ResumeUploader = ({ isOpen, onClose }) => {
  const [dragActive, setDragActive] = useState(false);
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleChange = (e) => {
    e.preventDefault();
    if (e.target.files && e.target.files.length > 0) {
      addFiles(e.target.files);
    }
  };

  const addFiles = (selectedFiles) => {
    const validFiles = Array.from(selectedFiles).filter(f => f.type === 'application/pdf');
    if (validFiles.length < selectedFiles.length) {
      alert("Only PDF files are supported");
    }
    
    const newItems = validFiles.map(f => ({
      id: Math.random().toString(36).substring(2, 9),
      name: f.name,
      size: f.size,
      status: 'queued',
      errorMsg: '',
      rawFile: f
    }));
    
    setFiles(prev => [...prev, ...newItems]);
  };

  const handleRemove = (id) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const handleUpload = async () => {
    const toUpload = files.filter(f => f.status === 'queued' || f.status === 'error');
    if (toUpload.length === 0) return;

    setUploading(true);

    await Promise.all(toUpload.map(async (item) => {
      setFiles(prev => prev.map(f => f.id === item.id ? { ...f, status: 'parsing', errorMsg: '' } : f));
      
      try {
        await candidateAPI.uploadResume(item.rawFile);
        setFiles(prev => prev.map(f => f.id === item.id ? { ...f, status: 'success' } : f));
      } catch (err) {
        const errorMsg = err.response?.data?.message || err.response?.data?.error || 'Failed to parse resume';
        setFiles(prev => prev.map(f => f.id === item.id ? { ...f, status: 'error', errorMsg } : f));
      }
    }));

    setUploading(false);
  };

  const handleClose = () => {
    const hasSuccess = files.some(f => f.status === 'success');
    setFiles([]);
    setUploading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    onClose();
    if (hasSuccess) {
      window.location.reload();
    }
  };

  const queuedOrFailedCount = files.filter(f => f.status === 'queued' || f.status === 'error').length;
  const isRetry = files.some(f => f.status === 'error');

  return (
    <div className="modal-overlay">
      <div className="modal-panel relative z-50 mx-auto max-w-2xl p-5 sm:p-7" role="dialog" aria-modal="true" aria-labelledby="resume-upload-title">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="section-kicker">Candidate intake</p>
            <h2 id="resume-upload-title" className="mt-1 text-xl font-semibold tracking-tight text-slate-950">Upload resumes</h2>
            <p className="mt-1 text-sm text-slate-500">Add PDF resumes to parse and review candidate profiles.</p>
          </div>
          <button
            onClick={handleClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            disabled={uploading}
            aria-label="Close resume upload"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Drop Zone */}
        <div className="mb-5">
          <div
            className={`rounded-xl border border-dashed p-7 text-center transition-colors ${
              dragActive 
                ? 'border-primary-500 bg-primary-50/50'
                : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            role="button"
            tabIndex={0}
            aria-label="Choose PDF resumes or drop files here"
          >
            <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-white text-primary-600 shadow-sm ring-1 ring-slate-200">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              Drop PDF resumes here, or <span className="font-semibold text-primary-700">browse files</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">Select one or multiple PDF files</p>
            
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              multiple
              onChange={handleChange}
              className="hidden"
            />
          </div>
        </div>

        {/* File List */}
        {files.length > 0 && (
          <div className="mb-5 max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2">
            {files.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-white p-3">
                <div className="mr-2 flex min-w-0 items-center gap-3">
                  <FileText className="h-5 w-5 flex-shrink-0 text-primary-600" aria-hidden="true" />
                  <div className="min-w-0 text-left">
                    <p className="truncate text-sm font-medium text-slate-800">{item.name}</p>
                    <p className="text-xs text-slate-500">{(item.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 flex-shrink-0">
                  {item.status === 'queued' && (
                    <span className="status-pill border-slate-200 bg-slate-50 text-slate-600">Queued</span>
                  )}
                  {item.status === 'parsing' && (
                    <span className="status-pill border-sky-200 bg-sky-50 text-sky-700">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      <span>Parsing...</span>
                    </span>
                  )}
                  {item.status === 'success' && (
                    <span className="status-pill border-emerald-200 bg-emerald-50 text-emerald-700">
                      <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Success</span>
                    </span>
                  )}
                  {item.status === 'error' && (
                    <div className="flex flex-col items-end">
                      <span className="status-pill border-rose-200 bg-rose-50 text-rose-700">
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Failed</span>
                      </span>
                      <p className="mt-1 max-w-[200px] truncate text-right text-[10px] text-rose-600" title={item.errorMsg}>
                        {item.errorMsg}
                      </p>
                    </div>
                  )}

                  {!uploading && item.status !== 'success' && (
                    <button
                      onClick={() => handleRemove(item.id)}
                      className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      title="Remove file"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal Controls */}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <button
            onClick={handleClose}
            className="btn-secondary flex-1"
            disabled={uploading}
          >
            {files.some(f => f.status === 'success') ? 'Finish' : 'Cancel'}
          </button>
          <button
            onClick={handleUpload}
            disabled={queuedOrFailedCount === 0 || uploading}
            className="btn-primary flex-1 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing Bulk...</span>
              </>
            ) : (
              <>
                {isRetry ? <RefreshCw className="w-4 h-4" /> : null}
                <span>{isRetry ? 'Retry Failed' : `Upload & Parse (${queuedOrFailedCount})`}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResumeUploader;