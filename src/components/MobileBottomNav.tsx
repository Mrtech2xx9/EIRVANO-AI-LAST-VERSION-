import React from 'react';
import {
  ClipboardList,
  FileText,
  GraduationCap,
  Home,
  PlayCircle,
} from 'lucide-react';
import { AppRoute, useApp } from '../context/AppContext';
import { t } from '../data/translations';

export function MobileBottomNav() {
  const { route, setRoute, language } = useApp();

  const items: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: t(language, 'navHome'), icon: Home },
    { id: 'classes', label: t(language, 'navClasses'), icon: GraduationCap },
    { id: 'videos', label: t(language, 'navVideos'), icon: PlayCircle },
    { id: 'library', label: t(language, 'navLibrary'), icon: FileText },
    { id: 'tests', label: t(language, 'navTests'), icon: ClipboardList },
  ];

  const isActive = (id: AppRoute) => {
    if (id === 'classes') {
      return route === 'classes' || route === 'subjects' || route === 'explore';
    }
    return route === id;
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#070912]/92 backdrop-blur-xl border-t border-slate-200 dark:border-[#4F8CFF]/20 pb-safe"
    >
      <div className="grid grid-cols-5 h-14 items-center">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] px-1 transition-colors active:scale-95 cursor-pointer ${
                active
                  ? 'text-sky-700 dark:text-[#45C8FF]'
                  : 'text-slate-500 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-medium tracking-tight mt-0.5 truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
