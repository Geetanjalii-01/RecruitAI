import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Brain, Lock, User } from 'lucide-react';
import { userAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import GlowCard from '../components/ui/GlowCard';

const Login = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = isLogin 
        ? await userAPI.login(username, password)
        : await userAPI.register(username, password);
      login(data.token, data.user); 
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative isolate min-h-[calc(100vh-4rem)] overflow-hidden bg-gradient-to-br from-slate-50 via-indigo-50/60 to-white px-4 py-10 sm:px-6 sm:py-14">
      <div className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full bg-indigo-200/30 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-violet-200/25 blur-3xl" aria-hidden="true" />
      <div className="relative z-10 mx-auto grid min-h-[min(680px,calc(100vh-8rem))] w-full max-w-5xl items-center gap-8 lg:grid-cols-[1fr_440px] lg:gap-16">
        <section className="mx-auto w-full max-w-lg text-center lg:mx-0 lg:text-left">
          <div className="mb-6 inline-flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 via-primary-600 to-violet-700 text-white shadow-lg shadow-indigo-900/20 ring-1 ring-white/80">
              <Brain className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-950">Recruit<span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">AI</span></span>
          </div>
          <p className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white/80 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-700 shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" aria-hidden="true" />
            Recruiting workspace
          </p>
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl">
            Make candidate review <span className="bg-gradient-to-r from-indigo-600 via-primary-600 to-violet-600 bg-clip-text text-transparent">clearer and more consistent.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-slate-600 lg:mx-0">
            Organize resumes, review job-related evidence, and manage your hiring workflow in one place.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2 lg:justify-start">
            {['Resume review', 'Role-based scoring', 'Hiring workflow'].map(label => (
              <span key={label} className="status-pill border-slate-200 bg-white text-slate-600">{label}</span>
            ))}
          </div>
        </section>

        <GlowCard className="w-full border-white/80 bg-white/90 p-6 shadow-xl shadow-indigo-950/[0.04] backdrop-blur sm:p-8">
          <div className="mb-7">
            <p className="section-kicker">{isLogin ? 'Welcome back' : 'Get started'}</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
              {isLogin ? 'Sign in to your account' : 'Create your account'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {isLogin ? 'Continue to your candidate workspace.' : 'Set up your recruiting workspace.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-slate-700">Username</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Your username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="field-control pl-10"
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="password"
                  type="password"
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-control pl-10"
                  required
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 disabled:opacity-60">
              {loading ? 'Please wait...' : (isLogin ? 'Sign in' : 'Create account')}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
            {isLogin ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => { setIsLogin(!isLogin); setError(''); }}
              className="font-semibold text-primary-700 hover:text-primary-800 hover:underline"
            >
              {isLogin ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </GlowCard>
      </div>
    </main>
  );
};

export default Login;