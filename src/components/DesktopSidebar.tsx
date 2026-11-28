import React from 'react';
import {
  BookOpen,
  ClipboardList,
  FileText,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  Moon,
  PlayCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { AppRoute, useApp } from '../context/AppContext';
import { t } from '../data/translations';

interface DesktopSidebarProps {
  onOpenSearch: () => void;
}

export function DesktopSidebar({ onOpenSearch }: DesktopSidebarProps) {
  const {
    route,
    setRoute,
    isOwner,
    language,
    setLanguage,
    theme,
    toggleTheme,
    selectedCurriculum,
    setSelectedCurriculum,
    selectedClass,
    setSelectedClass,
    openAiAssistant,
  } = useApp();

  const navItems: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: t(language, 'navHome'), icon: Home },
    { id: 'classes', label: t(language, 'navClasses'), icon: GraduationCap },
    { id: 'subjects', label: t(language, 'navSubjects'), icon: Layers },
    { id: 'explore', label: t(language, 'navExplore'), icon: BookOpen },
    { id: 'videos', label: t(language, 'navVideos'), icon: PlayCircle },
    { id: 'library', label: t(language, 'navLibrary'), icon: FileText },
    { id: 'tests', label: t(language, 'navTests'), icon: ClipboardList },
    { id: 'dashboard', label: t(language, 'navDashboard'), icon: LayoutDashboard },
    ...(isOwner ? [{ id: 'owner' as AppRoute, label: t(language, 'navOwner'), icon: ShieldCheck }] : []),
  ];

  return (
    <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-200 dark:border-[#4F8CFF]/20 bg-white/80 dark:bg-[#101526]/75 backdrop-blur-xl min-h-[calc(100vh-3.5rem)] sticky top-14 self-start p-4 space-y-6">
      {/* Quick Search */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-500 dark:text-[#A0A8BC] bg-slate-50 dark:bg-[#171D30]/80 border border-slate-200 dark:border-[#4F8CFF]/20 rounded-lg hover:border-[#45C8FF]/50 transition-colors cursor-pointer"
      >
        <Search className="w-3.5 h-3.5 shrink-0 text-[#45C8FF]" />
        <span className="truncate">Search syllabus & library...</span>
      </button>

      {/* Primary Sidebar Navigation */}
      <div className="space-y-1">
        <div className="px-2 pb-1 text-[11px] font-semibold text-slate-400 dark:text-[#A0A8BC]/70 uppercase tracking-wider">
          Navigation
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-all cursor-pointer ${
                active
                  ? 'bg-sky-50 dark:bg-gradient-to-r dark:from-[#4F8CFF]/25 dark:to-[#45C8FF]/15 text-sky-800 dark:text-[#45C8FF] border border-sky-200 dark:border-[#45C8FF]/35'
                  : 'text-slate-600 dark:text-[#A0A8BC] hover:bg-slate-100 dark:hover:bg-[#171D30] hover:text-slate-900 dark:hover:text-[#F5F7FF] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Quick Curriculum & Class Switcher */}
      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-[#4F8CFF]/15">
        <div className="px-2 text-[11px] font-semibold text-slate-400 dark:text-[#A0A8BC]/70 uppercase tracking-wider">
          Active Board & Class
        </div>
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#070912]/80 border border-transparent dark:border-[#4F8CFF]/20 rounded-lg">
          <button
            type="button"
            onClick={() => setSelectedCurriculum('kerala_scert')}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              selectedCurriculum === 'kerala_scert'
                ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                : 'text-slate-600 dark:text-[#A0A8BC]'
            }`}
          >
            Kerala
          </button>
          <button
            type="button"
            onClick={() => setSelectedCurriculum('cbse_ncert')}
            className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              selectedCurriculum === 'cbse_ncert'
                ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                : 'text-slate-600 dark:text-[#A0A8BC]'
            }`}
          >
            CBSE
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => {
                setSelectedClass(cls);
                if (route === 'home' || route === 'classes') {
                  setRoute('subjects');
                }
              }}
              className={`py-1.5 text-xs font-semibold rounded-md tabular-nums transition-all cursor-pointer ${
                selectedClass === cls
                  ? 'btn-gradient-primary shadow-sm'
                  : 'bg-slate-50 dark:bg-[#171D30]/75 text-slate-700 dark:text-[#A0A8BC] hover:bg-slate-100 dark:hover:bg-[#171D30] dark:hover:text-[#F5F7FF]'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>
      </div>

      {/* AI Assistant & Preferences */}
      <div className="mt-auto pt-4 border-t border-slate-100 dark:border-[#4F8CFF]/15 space-y-2.5">
        <button
          type="button"
          onClick={openAiAssistant}
          className="btn-3d btn-gradient-purple w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs rounded-lg cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{t(language, 'aiAssistant')}</span>
        </button>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-[#070912]/80 border border-transparent dark:border-[#4F8CFF]/20 rounded-lg flex-1">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`flex-1 py-1 text-xs font-medium rounded-md cursor-pointer ${
                language === 'en' ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm' : 'text-slate-500 dark:text-[#A0A8BC]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ml')}
              className={`flex-1 py-1 text-xs font-medium rounded-md cursor-pointer ${
                language === 'ml' ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm' : 'text-slate-500 dark:text-[#A0A8BC]'
              }`}
            >
              ML
            </button>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#171D30] text-slate-700 dark:text-[#E7C84B] hover:bg-slate-50 dark:hover:bg-[#1F2740] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
