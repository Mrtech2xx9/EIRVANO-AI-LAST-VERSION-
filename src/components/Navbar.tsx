import React, { useState } from 'react';
import {
  BookOpen,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AppRoute, useApp } from '../context/AppContext';
import { t } from '../data/translations';
import { CloudMediaImg } from './CloudMediaImg';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  onOpenSearch: () => void;
}

export function Navbar({ onOpenSearch }: NavbarProps) {
  const {
    user,
    isOwner,
    signInWithGoogle,
    logout,
    theme,
    toggleTheme,
    language,
    setLanguage,
    route,
    setRoute,
    siteSettings,
    openAiAssistant,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: AppRoute; label: string }[] = [
    { id: 'home', label: t(language, 'navHome') },
    { id: 'classes', label: t(language, 'navClasses') },
    { id: 'videos', label: t(language, 'navVideos') },
    { id: 'library', label: t(language, 'navLibrary') },
    { id: 'tests', label: t(language, 'navTests') },
    ...(user ? [{ id: 'dashboard' as AppRoute, label: t(language, 'navDashboard') }] : []),
    ...(isOwner ? [{ id: 'owner' as AppRoute, label: t(language, 'navOwner') }] : []),
  ];

  const isNavActive = (id: AppRoute) => {
    if (id === 'classes') {
      return route === 'classes' || route === 'subjects' || route === 'explore';
    }
    return route === id;
  };

  const handleNav = (id: AppRoute) => {
    setRoute(id);
    setMobileMenuOpen(false);
  };

  const rawSiteName = siteSettings.siteName?.trim();
  const brandText =
    !rawSiteName || rawSiteName === 'Smart Study Hub' || rawSiteName === 'EIRVANO AI'
      ? language === 'ml'
        ? 'EIRVANO AI'
        : 'EIRVANO AI'
      : rawSiteName;

  const logoSrc = siteSettings.logoUrl?.trim() || './assets/aistudio/file_0000000027d482089bcdc47b4c731690_ebf7901b.png';

  return (
    <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#070912]/88 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Website Brand Logo & Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 min-h-[40px] py-1 text-left font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-[#F5F7FF] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#45C8FF] rounded"
        >
          <CloudMediaImg
            src={logoSrc}
            fallbackSrc="./assets/aistudio/file_0000000027d482089bcdc47b4c731690_ebf7901b.png"
            alt="EIRVANO AI Website Logo"
            className="w-9 h-9 rounded-full object-cover border border-[#45C8FF]/50 shadow-sm shrink-0"
          />
          <span className="truncate max-w-[160px] sm:max-w-none">{brandText}</span>
        </button>

        {/* Zone 2: Clean Single-Line Website Navigation */}
        <nav aria-label="Primary website navigation" className="hidden lg:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'border-[#45C8FF] text-slate-900 dark:text-[#F5F7FF]'
                    : 'border-transparent text-slate-600 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:border-slate-300 dark:hover:border-white/25'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Website Utilities & Account Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search website"
            title="Search classes, subjects, videos & notes"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-600 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:border-[#45C8FF]/40 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          <div className="hidden sm:flex items-center p-0.5 bg-slate-100 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 rounded-lg">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2.5 py-1 min-h-[32px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'en'
                  ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                  : 'text-slate-600 dark:text-[#A0A8BC]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ml')}
              className={`px-2.5 py-1 min-h-[32px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'ml'
                  ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                  : 'text-slate-600 dark:text-[#A0A8BC]'
              }`}
            >
              മല
            </button>
          </div>

          <div className="hidden md:flex">
            <PWAInstallButton compact />
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-[#E7C84B] hover:border-[#45C8FF]/40 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs font-medium rounded-lg border border-slate-300 dark:border-white/15 bg-white/80 dark:bg-white/[0.05] text-slate-800 dark:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#45C8FF]" />
              <span>{t(language, 'signOut')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="btn-3d btn-gradient-primary px-4 min-h-[40px] text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t(language, 'signIn')}
            </button>
          )}

          <button
            type="button"
            aria-label="Toggle Navigation Menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Mobile Website Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-white/10 bg-white/98 dark:bg-[#0B0F1D]/98 backdrop-blur-xl px-4 py-4 space-y-3 shadow-2xl">
          <div className="grid grid-cols-1 gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isNavActive(item.id)
                    ? 'bg-sky-50 dark:bg-[#4F8CFF]/20 text-sky-800 dark:text-[#45C8FF]'
                    : 'text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center p-0.5 bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md cursor-pointer ${
                    language === 'en'
                      ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                      : 'text-slate-600 dark:text-[#A0A8BC]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('ml')}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md cursor-pointer ${
                    language === 'ml'
                      ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                      : 'text-slate-600 dark:text-[#A0A8BC]'
                  }`}
                >
                  മല
                </button>
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle Theme"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-[#E7C84B] cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAiAssistant();
                }}
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold rounded-lg border border-[#A855F7]/40 bg-gradient-to-r from-[#A855F7]/20 to-[#4F8CFF]/20 text-slate-900 dark:text-[#F5F7FF] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#45C8FF]" />
                <span>MR TECH AI</span>
              </button>

              <PWAInstallButton />

              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  className="px-3 min-h-[40px] text-xs font-medium rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-[#F5F7FF] cursor-pointer"
                >
                  {t(language, 'signOut')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
