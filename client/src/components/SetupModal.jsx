import React, { useState } from 'react';
import { Key, Lock, Loader2 } from 'lucide-react';
import { userAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const SetupModal = () => {
  const { showKeyModal, updateApiKeyStatus } = useAuth();
  const [apiKey, setApiKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!showKeyModal) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await userAPI.saveApiKey(apiKey);
      updateApiKeyStatus();
    } catch (err) {
      setError('Failed to save API Key. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-panel mx-auto max-w-md p-6 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="api-key-title">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-primary-50 text-primary-700">
            <Key className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="section-kicker">AI integration</p>
          <h2 id="api-key-title" className="mt-1 text-xl font-semibold tracking-tight text-slate-950">Set up your API key</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            RecruitAI uses Google Gemini. Please enter your API Key to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Paste your Gemini API Key here"
              autoComplete="new-password"
              className="field-control pl-10"
              required
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
              {error}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
            <p className="mb-1 flex items-center gap-2 font-semibold text-slate-800">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Security
            </p>
            <p>Your key is encrypted (AES-256) before storage and decrypted only when communicating with the AI service.</p>
          </div>

          <button
            type="submit"
            disabled={loading || !apiKey}
            className="btn-primary w-full py-3"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Securely Save Key'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default SetupModal;