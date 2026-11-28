import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  FileText,
  GraduationCap,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_LOGO_URL } from '../data/curriculumSeed';
import { MATERIAL_TYPE_LABELS } from '../types';
import { CloudMediaImg } from './CloudMediaImg';

export function HomeIntroView() {
  const {
    language,
    siteSettings,
    selectedCurriculum,
    setSelectedCurriculum,
    setSelectedClass,
    setSelectedSubjectId,
    setSelectedChapterId,
    subjects,
    chapters,
    materials,
    tests,
    studentProgress,
    setActiveVideoMaterial,
    setActivePdfMaterial,
    setRoute,
    openAiAssistant,
  } = useApp();

  const publishedMaterials = useMemo(
    () => materials.filter((m) => m.status === 'published'),
    [materials]
  );

  const publishedTests = useMemo(
    () => tests.filter((tItem) => tItem.status === 'published'),
    [tests]
  );

  const recentProgress = useMemo(
    () =>
      studentProgress
        .filter((p) => publishedMaterials.some((m) => m.id === p.materialId))
        .slice(0, 3),
    [studentProgress, publishedMaterials]
  );

  const featuredVideos = useMemo(
    () => publishedMaterials.filter((m) => m.materialType === 'video').slice(0, 3),
    [publishedMaterials]
  );

  const brandName = siteSettings.siteName || 'Smart Study Hub';

  const pillars = [
    {
      index: '01',
      title: language === 'ml' ? 'ബോർഡ് & ക്ലാസ് തിരഞ്ഞെടുപ്പ്' : 'Board & Class Navigation',
      desc:
        language === 'ml'
          ? 'കേരള SCERT, CBSE (NCERT) സിലബസുകൾ വേർതിരിച്ച് ക്ലാസ് 1 മുതൽ 10 വരെ ക്രമീകരിച്ചിരിക്കുന്നു.'
          : 'Separated Kerala State SCERT and CBSE NCERT curricula organized cleanly from Class 1 through Class 10.',
      action: language === 'ml' ? 'ക്ലാസുകൾ കാണുക' : 'Explore Classes',
      onClick: () => setRoute('classes'),
      icon: GraduationCap,
    },
    {
      index: '02',
      title: language === 'ml' ? 'വീഡിയോ ക്ലാസ്‌റൂം' : 'Chapter Video Classroom',
      desc:
        language === 'ml'
          ? 'ഓരോ അധ്യായത്തിനും വേഗത നിയന്ത്രണവും പ്ലേലിസ്റ്റും സഹിതമുള്ള വീഡിയോ പാഠങ്ങൾ.'
          : 'Chapter-by-chapter video lessons with playback speed controls, playlists, and automatic resume tracking.',
      action: language === 'ml' ? 'വീഡിയോകൾ തുറക്കുക' : 'Open Video Classroom',
      onClick: () => setRoute('videos'),
      icon: PlayCircle,
    },
    {
      index: '03',
      title: language === 'ml' ? 'PDF നോട്ടുകളും പാഠപുസ്തകങ്ങളും' : 'Digital PDF Study Library',
      desc:
        language === 'ml'
          ? 'പാഠപുസ്തകങ്ങൾ, നോട്ടുകൾ, വർക്ക്‌ഷീറ്റുകൾ, മുൻ വർഷ ചോദ്യപേപ്പറുകൾ എന്നിവ ഓൺലൈനായി വായിക്കാം.'
          : 'Read textbooks, revision notes, worksheets, and previous question papers directly inside the website viewer.',
      action: language === 'ml' ? 'ലൈബ്രറി തുറക്കുക' : 'Browse Study Library',
      onClick: () => setRoute('library'),
      icon: FileText,
    },
    {
      index: '04',
      title: language === 'ml' ? 'ഓൺലൈൻ പരീക്ഷകൾ' : 'Online Practice Exams',
      desc:
        language === 'ml'
          ? 'ടൈമറോടു കൂടിയ പരീക്ഷകൾ എഴുതാനും ഉടനടി ഉത്തരങ്ങൾ പരിശോധിക്കാനും പ്രത്യേക സംവിധാനം.'
          : 'Timed chapter tests with instant scoring and answer review tailored to each board and class.',
      action: language === 'ml' ? 'പരീക്ഷകൾ എഴുതുക' : 'Start Practice Tests',
      onClick: () => setRoute('tests'),
      icon: ClipboardList,
    },
  ];

  return (
    <div className="w-full">
      {/* 1. Full-Width Editorial Website Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-3">
              <CloudMediaImg
                src={siteSettings.logoUrl?.trim() || DEFAULT_LOGO_URL}
                fallbackSrc={DEFAULT_LOGO_URL}
                alt="EIRVANO AI Logo"
                className="w-10 h-10 rounded-full object-cover border border-[#45C8FF]/50 shadow-md shrink-0"
              />
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-sky-700 dark:text-[#45C8FF]">
                EIRVANO AI · Think · Create · Explore · Classes 1–10
              </p>
            </div>
            <h1 className="font-display text-[clamp(2.1rem,4.3vw,3.65rem)] font-bold tracking-tight leading-[1.08] text-slate-900 dark:text-[#F5F7FF] text-balance">
              {language === 'ml'
                ? 'EIRVANO AI – ഇന്റലിജന്റ് AI അസിസ്റ്റന്റ്'
                : 'EIRVANO AI – Intelligent AI Assistant'}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-[#A0A8BC] leading-relaxed max-w-2xl">
              {language === 'ml'
                ? 'ചോദ്യങ്ങൾക്ക് ഉത്തരം നൽകാനും പഠനത്തിനും ക്രിയേറ്റിവിറ്റിക്കും ദൈനംദിന കാര്യങ്ങൾക്കും വേണ്ടിയുള്ള നിങ്ങളുടെ സ്മാർട്ട് AI അസിസ്റ്റന്റ്. വിദ്യാർത്ഥികൾക്കും പഠിതാക്കൾക്കുമായി ക്ലാസ് 1–10 കേരള SCERT & CBSE വീഡിയോ ക്ലാസുകളും PDF നോട്ടുകളും പരീക്ഷകളും ലഭ്യമാണ്.'
                : 'Discover EIRVANO AI, your intelligent AI assistant for answering questions, learning, creativity, and everyday tasks. Built for students, creators, and everyday users, it combines instant AI assistance with Classes 1–10 Kerala SCERT and CBSE NCERT video classes, PDF notes, and practice tests.'}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => setRoute('classes')}
                className="btn-3d btn-gradient-primary inline-flex items-center justify-center gap-2 px-7 min-h-[48px] text-sm rounded-xl cursor-pointer w-full sm:w-auto"
              >
                <span>{language === 'ml' ? 'ക്ലാസ് തിരഞ്ഞെടുത്ത് പഠിക്കാം' : 'Select Your Class'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={openAiAssistant}
                className="inline-flex items-center justify-center gap-2 px-6 min-h-[48px] text-sm font-semibold rounded-xl border border-slate-300 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] text-slate-800 dark:text-[#F5F7FF] hover:border-[#45C8FF]/60 transition-colors cursor-pointer w-full sm:w-auto"
              >
                <Sparkles className="w-4 h-4 shrink-0 text-[#45C8FF]" />
                <span>{language === 'ml' ? 'EIRVANO AI തുറക്കുക' : 'Ask EIRVANO AI'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 shadow-2xl aspect-[4/3] bg-slate-900">
              <img
                src="./src/assets/images/hero_smart_study_1795801508609.jpg"
                alt="EIRVANO AI intelligent AI assistant and digital study workspace"
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-end p-6">
                <div className="text-white space-y-1">
                  <div className="text-xs font-medium text-[#E7C84B]">
                    Classes 1–10 Academic Portal
                  </div>
                  <div className="font-display text-lg font-semibold leading-snug">
                    Separate SCERT Kerala & CBSE NCERT Tracks
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Clean Editorial Metrics Strip */}
      <section className="border-b border-slate-200/80 dark:border-white/10 bg-white/50 dark:bg-white/[0.02]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x lg:divide-slate-200 dark:lg:divide-white/10">
          <div className="lg:pr-6">
            <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">Education Systems</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F5F7FF] mt-1 tabular-nums">
              2 Boards
            </div>
            <div className="text-xs text-slate-600 dark:text-[#A0A8BC] mt-1">
              Kerala SCERT & CBSE NCERT
            </div>
          </div>
          <div className="lg:px-6">
            <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">School Coverage</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#45C8FF] mt-1 tabular-nums">
              Classes 1–10
            </div>
            <div className="text-xs text-slate-600 dark:text-[#A0A8BC] mt-1">
              Primary to High School
            </div>
          </div>
          <div className="lg:px-6">
            <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">Organized Syllabus</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F5F7FF] mt-1 tabular-nums">
              {subjects.length} Subjects
            </div>
            <div className="text-xs text-slate-600 dark:text-[#A0A8BC] mt-1 tabular-nums">
              {chapters.length} structured chapters
            </div>
          </div>
          <div className="lg:pl-6">
            <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">Published Library</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#E7C84B] mt-1 tabular-nums">
              {publishedMaterials.length + publishedTests.length} Items
            </div>
            <div className="text-xs text-slate-600 dark:text-[#A0A8BC] mt-1">
              Videos, PDFs & Online Tests
            </div>
          </div>
        </div>
      </section>

      {/* 3. Direct Class 1–10 Website Directory & Board Tracks */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7FF]">
              {language === 'ml'
                ? 'നിങ്ങളുടെ ബോർഡും ക്ലാസും തിരഞ്ഞെടുക്കുക'
                : 'Choose your syllabus board and class'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#A0A8BC]">
              Jump straight into your board’s subjects and chapters, or pick any class from 1 to 10 below.
            </p>
          </div>

          <div className="flex items-center p-1 bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setSelectedCurriculum('kerala_scert')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedCurriculum === 'kerala_scert'
                  ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                  : 'text-slate-600 dark:text-[#A0A8BC]'
              }`}
            >
              Kerala SCERT
            </button>
            <button
              type="button"
              onClick={() => setSelectedCurriculum('cbse_ncert')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                selectedCurriculum === 'cbse_ncert'
                  ? 'bg-white dark:bg-[#4F8CFF]/25 text-slate-900 dark:text-[#45C8FF] shadow-sm'
                  : 'text-slate-600 dark:text-[#A0A8BC]'
              }`}
            >
              CBSE (NCERT)
            </button>
          </div>
        </div>

        {/* Direct Class 1-10 Quick Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => {
                setSelectedClass(cls);
                setRoute('subjects');
              }}
              className="group p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.03] hover:border-[#45C8FF] hover:bg-sky-50/70 dark:hover:bg-[#4F8CFF]/15 transition-all text-center cursor-pointer"
            >
              <div className="text-[11px] text-slate-500 dark:text-[#A0A8BC]">Class</div>
              <div className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF] group-hover:text-sky-700 dark:group-hover:text-[#45C8FF] tabular-nums">
                {cls}
              </div>
            </button>
          ))}
        </div>

        {/* Board Track Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <button
            type="button"
            onClick={() => {
              setSelectedCurriculum('kerala_scert');
              setRoute('classes');
            }}
            className="glass-card card-lift group text-left rounded-2xl overflow-hidden cursor-pointer grid grid-cols-1 sm:grid-cols-12 items-stretch"
          >
            <div className="sm:col-span-5 h-48 sm:h-full bg-slate-100 dark:bg-[#101526]">
              <img
                src="./src/assets/images/kerala_scert_cover_1795801508753.jpg"
                alt="Kerala State SCERT textbooks on wooden study desk"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-medium text-sky-700 dark:text-[#E7C84B]">
                  State Syllabus · Classes 1–10
                </div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  Kerala State (SCERT)
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                  SCERT Kerala textbooks, Malayalam & English medium chapters, study notes, and exam preparation.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-[#45C8FF]">
                <span>Browse Kerala Classes 1–10</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedCurriculum('cbse_ncert');
              setRoute('classes');
            }}
            className="glass-card card-lift group text-left rounded-2xl overflow-hidden cursor-pointer grid grid-cols-1 sm:grid-cols-12 items-stretch"
          >
            <div className="sm:col-span-5 h-48 sm:h-full bg-slate-100 dark:bg-[#101526]">
              <img
                src="./src/assets/images/cbse_ncert_cover_1795801509895.jpg"
                alt="CBSE NCERT mathematics and science textbooks"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="sm:col-span-7 p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-medium text-sky-700 dark:text-[#45C8FF]">
                  Central Syllabus · Classes 1–10
                </div>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  CBSE (NCERT)
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                  NCERT textbook-aligned chapters, Mathematics & Science resources, worksheets, and board tests.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-[#45C8FF]">
                <span>Browse CBSE Classes 1–10</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 4. Editorial Learning Sections + Featured Videos */}
      <section className="border-t border-slate-200/80 dark:border-white/10 bg-white/40 dark:bg-white/[0.015]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 space-y-10">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7FF]">
              {language === 'ml' ? 'പഠന സൗകര്യങ്ങൾ' : 'Dedicated portals for every study mode'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#A0A8BC]">
              Switch seamlessly between recorded video lessons, digital PDF books, and timed practice tests.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.index}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0D1221]/80 p-6 flex flex-col justify-between gap-6"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#A0A8BC]">
                      <span className="font-mono-tabular">{pillar.index}</span>
                      <Icon className="w-4 h-4 text-[#45C8FF]" />
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      {pillar.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={pillar.onClick}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer w-fit"
                  >
                    <span>{pillar.action}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Live Featured Videos Row (when published videos exist) */}
          {featuredVideos.length > 0 && (
            <div className="pt-4 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
                  Latest Video Lessons
                </h3>
                <button
                  type="button"
                  onClick={() => setRoute('videos')}
                  className="text-xs font-semibold text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer"
                >
                  View all videos
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {featuredVideos.map((vid) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => {
                      setSelectedCurriculum(vid.curriculumId);
                      setSelectedClass(vid.classNumber);
                      setSelectedSubjectId(vid.subjectId);
                      setSelectedChapterId(vid.chapterId);
                      setActiveVideoMaterial(vid);
                      setRoute('videos');
                    }}
                    className="group text-left rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0D1221]/80 hover:border-[#45C8FF]/50 transition-all cursor-pointer"
                  >
                    <div className="aspect-video bg-slate-900 relative overflow-hidden">
                      <img
                        src="./src/assets/images/video_lecture_thumb_1795801510006.jpg"
                        alt={vid.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                          <PlayCircle className="w-4 h-4 text-[#45C8FF]" />
                          <span>Watch Lesson</span>
                        </span>
                      </div>
                    </div>
                    <div className="p-4 space-y-1">
                      <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                        Class {vid.classNumber} · {vid.curriculumId === 'kerala_scert' ? 'SCERT' : 'CBSE'}
                      </div>
                      <div className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                        {vid.title}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5. EIRVANO AI Website Spotlight */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="rounded-3xl border border-slate-200 dark:border-[#4F8CFF]/25 bg-gradient-to-r from-slate-900 via-[#101833] to-[#191438] text-white p-8 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 max-w-2xl">
            <CloudMediaImg
              src={siteSettings.logoUrl?.trim() || DEFAULT_LOGO_URL}
              fallbackSrc={DEFAULT_LOGO_URL}
              alt="EIRVANO AI – Think · Create · Explore"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-[#45C8FF]/50 shadow-xl shrink-0"
            />
            <div className="space-y-2.5">
              <div className="text-xs font-semibold tracking-wide text-[#45C8FF]">
                EIRVANO AI · Intelligent AI Assistant
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-balance">
                {language === 'ml'
                  ? 'ഉത്തരങ്ങൾക്കും പഠനത്തിനും EIRVANO AI എപ്പോഴും കൂടെയുണ്ട്'
                  : 'Answering questions, learning, creativity, and everyday tasks with EIRVANO AI.'}
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Open the EIRVANO AI Assistant from any page on the website for instant answers, clear explanations, creative ideas, and everyday study and productivity support.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openAiAssistant}
            className="btn-3d btn-gradient-primary inline-flex items-center justify-center gap-2 px-7 min-h-[48px] text-sm rounded-xl shrink-0 cursor-pointer w-full sm:w-auto"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Open EIRVANO AI</span>
          </button>
        </div>
      </section>

      {/* 6. Signed-in Continue Learning Shelf */}
      {recentProgress.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 space-y-5">
          <div className="flex items-center justify-between gap-2 pt-8 border-t border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-700 dark:text-[#45C8FF] shrink-0" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                Resume Recent Study
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setRoute('dashboard')}
              className="min-h-[36px] inline-flex items-center px-2 text-xs font-medium text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer"
            >
              My Learning Dashboard
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {recentProgress.map((item) => {
              const mat = publishedMaterials.find((m) => m.id === item.materialId);
              if (!mat) return null;
              return (
                <button
                  key={item.materialId}
                  type="button"
                  onClick={() => {
                    setSelectedCurriculum(mat.curriculumId);
                    setSelectedClass(mat.classNumber);
                    setSelectedSubjectId(mat.subjectId);
                    setSelectedChapterId(mat.chapterId);
                    if (mat.materialType === 'video') {
                      setActiveVideoMaterial(mat);
                      setRoute('videos');
                    } else {
                      setActivePdfMaterial(mat);
                      setRoute('library');
                    }
                  }}
                  className="glass-card card-lift text-left p-4 rounded-xl space-y-1 cursor-pointer min-h-[44px]"
                >
                  <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                    Class {mat.classNumber} · {MATERIAL_TYPE_LABELS[mat.materialType][language]}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                    {mat.title}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
