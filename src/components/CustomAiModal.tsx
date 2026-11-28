import React, { useState } from 'react';
import { ArrowLeft, ExternalLink, Maximize2, Minimize2, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function CustomAiModal() {
  const { siteSettings, customAiModalOpen, setCustomAiModalOpen } = useApp();
  const [expanded, setExpanded] = useState(false);

  if (!customAiModalOpen) return null;

  const url = siteSettings.customAiUrl?.trim() || 'https://mr-tech-ai-1.ai.studio/';

  return (
    <div
      className={
        expanded
          ? 'fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-xl'
          : 'fixed inset-0 sm:inset-auto sm:bottom-24 sm:right-6 z-50 flex flex-col sm:w-[430px] md:w-[460px] sm:h-[640px] sm:max-h-[calc(100vh-7.5rem)] bg-[#070912] sm:rounded-2xl border-0 sm:border sm:border-[#4F8CFF]/40 shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden'
      }
    >
      {/* Top Widget Header with Back Button */}
      <header className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 bg-[#070912]/95 border-b border-[#4F8CFF]/30 shadow-md shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-xl bg-gradient-to-tr from-cyan-500/20 to-purple-500/20 text-cyan-400 border border-cyan-500/30 shrink-0">
            <Sparkles className="w-4 h-4 animate-pulse" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-white truncate">
              MR TECH AI
            </h2>
            <p className="text-[11px] text-[#A0A8BC] truncate">{url}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Compact Widget' : 'Expand Fullscreen'}
            title={expanded ? 'Compact Widget' : 'Expand Fullscreen'}
            className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open MR TECH AI in new tab"
            title="Open MR TECH AI in new tab"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:border-cyan-400/40 cursor-pointer transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setCustomAiModalOpen(false)}
            className="btn-3d btn-gradient-primary inline-flex items-center gap-1 px-2.5 sm:px-3 min-h-[34px] text-xs font-semibold rounded-lg text-white shadow-md cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{expanded ? 'Back to Website' : 'Back'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCustomAiModalOpen(false)}
            aria-label="Close widget"
            className="sm:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Embedded MR TECH AI App */}
      <div className="flex-1 relative bg-[#070912]">
        <iframe
          src={url}
          title="MR TECH AI"
          className="w-full h-full border-0 bg-[#070912]"
          allow="clipboard-write; microphone; camera;"
        />
      </div>
    </div>
  );
}
