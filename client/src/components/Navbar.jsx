import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Brain, Plus, LogOut, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="sticky top-0 z-40 border-b border-indigo-100/80 bg-white/90 shadow-[0_8px_24px_-24px_rgba(49,46,129,0.42)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="group flex min-w-0 items-center gap-3" aria-label="RecruitAI home">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-primary-600 to-violet-700 text-white shadow-md shadow-indigo-900/20 ring-1 ring-white/70 transition-transform duration-200 group-hover:-rotate-3 group-hover:scale-105">
            <Brain className="h-5 w-5" aria-hidden="true" />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-sky-300" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-tight text-slate-950">Recruit<span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">AI</span></span>
            <span className="hidden text-[11px] font-medium tracking-wide text-slate-500 sm:block">TALENT INTELLIGENCE</span>
          </div>
        </Link>

        {user && (
          <div className="flex items-center gap-1 sm:gap-3">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
                isActive ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
              }`}
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Overview</span>
            </NavLink>
            <NavLink
              to="/create-job"
              className="btn-primary min-h-9 px-3 sm:px-4"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">New job</span>
              <span className="sr-only sm:hidden">Create job configuration</span>
            </NavLink>
            <div className="mx-1 hidden h-7 w-px bg-slate-200 sm:block" />
            <div className="hidden max-w-36 truncate text-sm font-medium text-slate-600 md:block" title={user.username}>
              {user.username}
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 sm:px-3"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden text-sm font-semibold sm:inline">Sign out</span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;