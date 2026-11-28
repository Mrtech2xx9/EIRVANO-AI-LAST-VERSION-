import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { ParticleBackground } from './components/ParticleBackground';
import { Navbar } from './components/Navbar';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { HomeIntroView } from './components/HomeIntroView';
import { ClassSelectView } from './components/ClassSelectView';
import { SubjectSelectView } from './components/SubjectSelectView';
import { StudentHomeView } from './components/StudentHomeView';
import { VideoLearningView } from './components/VideoLearningView';
import { PdfLibraryView } from './components/PdfLibraryView';
import { TestsView } from './components/TestsView';
import { StudentDashboardView } from './components/StudentDashboardView';
import { OwnerPanelView } from './components/OwnerPanelView';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { GlobalFloatingAiButton } from './components/GlobalFloatingAiButton';
import { CustomAiModal } from './components/CustomAiModal';

function AppShell() {
  const {
    route,
    setRoute,
    setSelectedCurriculum,
    isOwner,
    siteSettings,
    openAiAssistant,
  } = useApp();
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 dark:bg-[#070912] bg-ambient-glow text-slate-900 dark:text-[#F5F7FF] overflow-x-clip">
      <ParticleBackground />

      <div className="relative z-10 flex-1 flex flex-col min-h-screen">
        <Navbar onOpenSearch={() => setSearchOpen(true)} />

        <main className="flex-1 w-full">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={route}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {route === 'home' && <HomeIntroView />}
              {route === 'classes' && <ClassSelectView />}
              {route === 'subjects' && <SubjectSelectView />}
              {route === 'explore' && <StudentHomeView />}
              {route === 'videos' && <VideoLearningView />}
              {route === 'library' && <PdfLibraryView />}
              {route === 'tests' && <TestsView />}
              {route === 'dashboard' && <StudentDashboardView />}
              {route === 'owner' && <OwnerPanelView />}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Full Website Editorial Footer */}
        <footer className="border-t border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#060810]/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12">
              <div className="md:col-span-5 space-y-3">
                <div className="flex items-center gap-2.5 font-display text-lg font-bold text-slate-900 dark:text-[#F5F7FF]">
                  <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#4F8CFF] to-[#45C8FF] flex items-center justify-center text-[#070912]">
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <span>{siteSettings.siteName || 'Smart Study Hub'}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-[#A0A8BC] leading-relaxed max-w-md">
                  {siteSettings.tagline || 'Classes 1–10 · Kerala SCERT & CBSE NCERT'}. Organized chapter-by-chapter video classrooms, digital study notes, and online practice exams.
                </p>
              </div>

              <div className="md:col-span-3 space-y-3">
                <div className="text-xs font-semibold tracking-wide text-slate-900 dark:text-[#F5F7FF]">
                  Curricula
                </div>
                <ul className="space-y-2 text-sm text-slate-600 dark:text-[#A0A8BC]">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCurriculum('kerala_scert');
                        setRoute('classes');
                      }}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      Kerala State (SCERT)
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCurriculum('cbse_ncert');
                        setRoute('classes');
                      }}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      CBSE (NCERT)
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setRoute('classes')}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      Classes 1 to 10
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setRoute('dashboard')}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      My Learning Progress
                    </button>
                  </li>
                </ul>
              </div>

              <div className="md:col-span-4 space-y-3">
                <div className="text-xs font-semibold tracking-wide text-slate-900 dark:text-[#F5F7FF]">
                  Learning Portal
                </div>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-600 dark:text-[#A0A8BC]">
                  <li>
                    <button
                      type="button"
                      onClick={() => setRoute('home')}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      Home
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setRoute('videos')}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      Video Classroom
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setRoute('library')}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      Study Library
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setRoute('tests')}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      Online Tests
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={openAiAssistant}
                      className="hover:text-sky-700 dark:hover:text-[#45C8FF] transition-colors cursor-pointer"
                    >
                      MR TECH AI
                    </button>
                  </li>
                  {isOwner && (
                    <li>
                      <button
                        type="button"
                        onClick={() => setRoute('owner')}
                        className="hover:text-amber-600 dark:hover:text-[#E7C84B] transition-colors cursor-pointer"
                      >
                        Owner Panel
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-[#A0A8BC]">
              <div>
                © {new Date().getFullYear()} {siteSettings.siteName || 'Smart Study Hub'}. All academic resources organized by syllabus.
              </div>
              <div>Kerala State SCERT · CBSE NCERT · Classes 1–10</div>
            </div>
          </div>
        </footer>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <AiAssistantDrawer />
      <GlobalFloatingAiButton />
      <CustomAiModal />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
