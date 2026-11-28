import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';

export function GlobalFloatingAiButton() {
  const {
    siteSettings,
    aiDrawerOpen,
    setAiDrawerOpen,
    customAiModalOpen,
    setCustomAiModalOpen,
    language,
  } = useApp();

  const hasCustomUrl = Boolean(siteSettings.customAiUrl?.trim());
  const isOpen = hasCustomUrl ? customAiModalOpen : aiDrawerOpen;

  const handleAiClick = () => {
    if (hasCustomUrl) {
      setAiDrawerOpen(false);
      setCustomAiModalOpen(!customAiModalOpen);
    } else {
      setCustomAiModalOpen(false);
      setAiDrawerOpen(!aiDrawerOpen);
    }
  };

  return (
    <div className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-40 flex items-center gap-2.5 pb-safe">
      {!isOpen && (
        <button
          type="button"
          onClick={handleAiClick}
          className="hidden md:inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0F172A]/90 border border-cyan-400/35 text-xs font-semibold text-cyan-100 shadow-lg backdrop-blur-md hover:border-cyan-300/60 transition-colors cursor-pointer"
        >
          <span>MR TECH AI</span>
        </button>
      )}

      <div className="relative group">
        {/* Soft glowing ambient ring */}
        <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-cyan-500 via-blue-600 to-purple-600 opacity-70 blur-md group-hover:opacity-100 transition duration-300" />

        <button
          type="button"
          onClick={handleAiClick}
          aria-label={isOpen ? 'Close MR TECH AI Widget' : t(language, 'aiAssistant')}
          title={isOpen ? 'Close MR TECH AI' : 'Open MR TECH AI'}
          className="btn-3d relative flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-tr from-[#0F172A] via-[#1E1B4B] to-[#312E81] dark:from-[#0F172A] dark:via-[#1E1B4B] dark:to-[#4C1D95] text-white shadow-2xl border border-cyan-400/40 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
        >
          <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-cyan-500/20 via-blue-500/20 to-purple-500/20 pointer-events-none" />
          {isOpen ? (
            <X className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-300 dark:text-[#45C8FF] shrink-0 relative z-10" />
          ) : (
            <Sparkles className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-300 dark:text-[#45C8FF] shrink-0 relative z-10" />
          )}
        </button>
      </div>
    </div>
  );
}
