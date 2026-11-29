import React, { Suspense, lazy, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './context/AppContext';
import { DEFAULT_LOGO_URL } from './data/curriculumSeed';
import { CloudMediaImg } from './components/CloudMediaImg';
import { ParticleBackground } from './components/ParticleBackground';
import { Navbar } from './components/Navbar';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { HomeIntroView } from './components/HomeIntroView';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { GlobalFloatingAiButton } from './components/GlobalFloatingAiButton';
import { CustomAiModal } from './components/CustomAiModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';

const ClassSelectView = lazy(() =>
  import('./components/ClassSelectView').then((m) => ({ default: m.ClassSelectView }))
);
const SubjectSelectView = lazy(() =>
  import('./components/SubjectSelectView').then((m) => ({ default: m.SubjectSelectView }))
);
const StudentHomeView = lazy(() =>
  import('./components/StudentHomeView').then((m) => ({ default: m.StudentHomeView }))
);
const VideoLearningView = lazy(() =>
  import('./components/VideoLearningView').then((m) => ({ default: m.VideoLearningView }))
);
const PdfLibraryView = lazy(() =>
  import('./components/PdfLibraryView').then((m) => ({ default: m.PdfLibraryView }))
);
const TestsView = lazy(() =>
  import('./components/TestsView').then((m) => ({ default: m.TestsView }))
);
const StudentDashboardView = lazy(() =>
  import('./components/StudentDashboardView').then((m) => ({ default: m.StudentDashboardView }))
);
const OwnerPanelView = lazy(() =>
  import('./components/OwnerPanelView').then((m) => ({ default: m.OwnerPanelView }))
);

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
              <Suspense
                fallback={
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
                    Loading page…
                  </div>
                }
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
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Full Website Editorial Footer */}
        <footer className="border-t border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#060810]/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12">
              <div className="md:col-span-5 space-y-3">
                <div className="flex items-center gap-3 font-display text-lg font-bold text-slate-900 dark:text-[#F5F7FF]">
                  <CloudMediaImg
                    src={siteSettings.logoUrl?.trim() || DEFAULT_LOGO_URL}
                    fallbackSrc={DEFAULT_LOGO_URL}
                    alt="EIRVANO AI Logo"
                    className="w-9 h-9 rounded-full object-cover border border-[#45C8FF]/45 shrink-0"
                  />
                  <span>
                    {siteSettings.siteName && siteSettings.siteName !== 'Smart Study Hub'
                      ? siteSettings.siteName
                      : 'EIRVANO AI – Intelligent AI Assistant'}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-[#A0A8BC] leading-relaxed max-w-md">
                  Discover EIRVANO AI, your intelligent AI assistant for answering questions, learning, creativity, and everyday tasks, alongside Classes 1–10 Kerala SCERT &amp; CBSE NCERT resources.
                </p>
                <div className="pt-1">
                  <PWAInstallButton allowInInstalledMode />
                </div>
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
                © {new Date().getFullYear()} EIRVANO AI – Intelligent AI Assistant. Think · Create · Explore.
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
      <OfflineIndicator />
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
