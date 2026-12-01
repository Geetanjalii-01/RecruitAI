import React from 'react';
import { Github, Linkedin, Mail, Heart, Code } from 'lucide-react';
import GlowCard from './ui/GlowCard';

const AboutSection = () => {
  return (
    <GlowCard className="mt-8 p-6 text-center sm:p-8">
      <div className="mx-auto flex max-w-2xl flex-col items-center justify-center gap-4">
        
        {/* Title / Name */}
        <div className="space-y-2">
          <h3 className="flex flex-wrap items-center justify-center gap-2 text-xl font-semibold tracking-tight text-slate-950">
            Created by <span className="text-primary-700">Geetanjali Saini</span>
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
            Built with MERN Stack + Python & Gemini AI to revolutionize the recruitment process.
          </p>
        </div>

        {/* Social Links */}
        <div className="mt-2 flex items-center justify-center gap-7">
          {/* LinkedIn */}
          <a 
            href="https://www.linkedin.com/in/sainigeetanjali/"
            target="_blank" 
            rel="noopener noreferrer"
            className="group flex min-w-14 flex-col items-center gap-2 rounded-lg p-2 focus-visible:outline-none"
            aria-label="LinkedIn profile"
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600 transition-colors group-hover:bg-primary-600 group-hover:text-white">
              <Linkedin className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-xs font-medium text-slate-500 group-hover:text-primary-700">LinkedIn</span>
          </a>

          {/* GitHub */}
          <a 
            href="https://github.com/Geetanjalii-01"
            target="_blank" 
            rel="noopener noreferrer"
            className="group flex min-w-14 flex-col items-center gap-2 rounded-lg p-2 focus-visible:outline-none"
            aria-label="GitHub profile"
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600 transition-colors group-hover:bg-slate-800 group-hover:text-white">
              <Github className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-xs font-medium text-slate-500 group-hover:text-slate-800">GitHub</span>
          </a>

          {/* Email */}
          <a 
            href="mailto:geetanjali.saini.it@gmail.com"
            className="group flex min-w-14 flex-col items-center gap-2 rounded-lg p-2 focus-visible:outline-none"
            aria-label="Email Geetanjali Saini"
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600 transition-colors group-hover:bg-primary-600 group-hover:text-white">
              <Mail className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-xs font-medium text-slate-500 group-hover:text-primary-700">Email</span>
          </a>
        </div>

        {/* Footer Note */}
        <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-2 border-t border-slate-100 pt-5 text-xs text-slate-400">
          <Code className="h-3.5 w-3.5" />
          <span>Developed with</span>
          <Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
          <span>for Placement Season 2026</span>
        </div>

      </div>
    </GlowCard>
  );
};

export default AboutSection;