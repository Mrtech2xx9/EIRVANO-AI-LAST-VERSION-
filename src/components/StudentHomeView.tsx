import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileText,
  FolderOpen,
  PlayCircle,
  Sparkles,
  Video,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';
import { toggleCompletedChapter, upsertStudentProgress } from '../lib/firestoreService';
import { MATERIAL_TYPE_LABELS, TEST_CATEGORY_LABELS } from '../types';
import { SubjectIcon } from './SubjectIcon';
import { CloudMediaImg } from './CloudMediaImg';

export function StudentHomeView() {
  const {
    user,
    isOwner,
    language,
    selectedCurriculum,
    selectedYear,
    selectedClass,
    setSelectedClass,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedChapterId,
    setSelectedChapterId,
    subjects,
    chapters,
    materials,
    tests,
    studentProgress,
    completedChapters,
    setRoute,
    setActiveVideoMaterial,
    setActivePdfMaterial,
    setActiveTestToTake,
    openAiAssistant,
    signInWithGoogle,
  } = useApp();

  const publishedMaterials = useMemo(
    () => materials.filter((m) => m.status === 'published'),
    [materials]
  );

  const publishedTests = useMemo(
    () => tests.filter((test) => test.status === 'published'),
    [tests]
  );

  const classSubjects = useMemo(
    () =>
      subjects.filter(
        (s) => s.curriculumId === selectedCurriculum && s.classNumber === selectedClass
      ),
    [subjects, selectedCurriculum, selectedClass]
  );

  const activeSubject = useMemo(
    () => classSubjects.find((s) => s.id === selectedSubjectId) || classSubjects[0] || null,
    [classSubjects, selectedSubjectId]
  );

  const subjectChapters = useMemo(
    () => chapters.filter((ch) => ch.subjectId === (activeSubject?.id || '')),
    [chapters, activeSubject]
  );

  // Drill-down: only active when user explicitly clicks on a chapter
  const activeChapter = useMemo(
    () => (selectedChapterId ? subjectChapters.find((ch) => ch.id === selectedChapterId) || null : null),
    [subjectChapters, selectedChapterId]
  );

  const activeChapterIdx = useMemo(
    () => (activeChapter ? subjectChapters.findIndex((ch) => ch.id === activeChapter.id) : -1),
    [subjectChapters, activeChapter]
  );
  const prevChapter = activeChapterIdx > 0 ? subjectChapters[activeChapterIdx - 1] : null;
  const nextChapter =
    activeChapterIdx >= 0 && activeChapterIdx < subjectChapters.length - 1
      ? subjectChapters[activeChapterIdx + 1]
      : null;

  const chapterMaterials = useMemo(
    () =>
      publishedMaterials.filter(
        (m) =>
          m.curriculumId === selectedCurriculum &&
          m.classNumber === selectedClass &&
          m.subjectId === (activeSubject?.id || '') &&
          activeChapter &&
          m.chapterId === activeChapter.id
      ),
    [publishedMaterials, selectedCurriculum, selectedClass, activeSubject, activeChapter]
  );

  const chapterVideos = useMemo(
    () => chapterMaterials.filter((m) => m.materialType === 'video'),
    [chapterMaterials]
  );

  const chapterDocs = useMemo(
    () => chapterMaterials.filter((m) => m.materialType !== 'video'),
    [chapterMaterials]
  );

  const chapterTests = useMemo(
    () =>
      publishedTests.filter(
        (test) =>
          test.curriculumId === selectedCurriculum &&
          test.classNumber === selectedClass &&
          test.subjectId === (activeSubject?.id || '') &&
          activeChapter &&
          test.chapterId === activeChapter.id
      ),
    [publishedTests, selectedCurriculum, selectedClass, activeSubject, activeChapter]
  );

  const completedChapterIds = useMemo(
    () => new Set(completedChapters.map((c) => c.chapterId)),
    [completedChapters]
  );

  const progressByMaterial = useMemo(
    () => new Map(studentProgress.map((p) => [p.materialId, p])),
    [studentProgress]
  );

  const isActiveChapterCompleted = activeChapter ? completedChapterIds.has(activeChapter.id) : false;

  const handleToggleChapterDone = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!activeChapter) return;
    await toggleCompletedChapter(user.uid, activeChapter, !isActiveChapterCompleted);
  };

  const handleSelectChapter = (chId: string) => {
    setSelectedChapterId(chId);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBackToChapters = () => {
    setSelectedChapterId('');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-[#A0A8BC]">
          <button
            type="button"
            onClick={() => setRoute('home')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-900 dark:hover:text-[#45C8FF] cursor-pointer"
          >
            {t(language, 'navHome')}
          </button>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <button
            type="button"
            onClick={() => setRoute('classes')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-900 dark:hover:text-[#45C8FF] cursor-pointer"
          >
            Class {selectedClass}
          </button>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <button
            type="button"
            onClick={() => setRoute('subjects')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-900 dark:hover:text-[#45C8FF] cursor-pointer"
          >
            {t(language, 'navSubjects')}
          </button>
          {activeSubject && (
            <>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              {activeChapter ? (
                <button
                  type="button"
                  onClick={handleBackToChapters}
                  className="min-h-[36px] inline-flex items-center hover:text-slate-900 dark:hover:text-[#45C8FF] cursor-pointer truncate max-w-[140px] sm:max-w-none"
                >
                  {language === 'ml' && activeSubject.nameMl ? activeSubject.nameMl : activeSubject.name}
                </button>
              ) : (
                <span className="font-medium text-slate-900 dark:text-[#F5F7FF] truncate max-w-[180px] sm:max-w-none">
                  {language === 'ml' && activeSubject.nameMl ? activeSubject.nameMl : activeSubject.name}
                </span>
              )}
            </>
          )}
          {activeChapter && (
            <>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold text-sky-600 dark:text-[#45C8FF] truncate max-w-[160px] sm:max-w-none">
                Ch {activeChapter.chapterNumber}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeChapter ? (
            <button
              type="button"
              onClick={handleBackToChapters}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 text-xs font-medium rounded-lg border border-sky-400/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{language === 'ml' ? 'തിരികെ ചാപ്റ്ററുകളിലേക്ക്' : 'Back to Chapters'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRoute('subjects')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/60 dark:bg-[#171D30]/80 text-slate-700 dark:text-[#F5F7FF] hover:border-[#45C8FF]/50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{language === 'ml' ? 'എല്ലാ വിഷയങ്ങളും' : 'All Subjects'}</span>
            </button>
          )}
        </div>
      </nav>

      {/* Subject Context Banner */}
      <div className="glass-card rounded-2xl p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {activeSubject && (
            <SubjectIcon
              iconName={activeSubject.iconName}
              imageUrl={activeSubject.imageUrl}
              alt={activeSubject.name}
              className="w-5 h-5"
              boxClassName="w-11 h-11 rounded-xl"
            />
          )}
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-semibold text-sky-700 dark:text-[#45C8FF] tabular-nums">
              {selectedCurriculum === 'kerala_scert' ? 'Kerala State (SCERT)' : 'CBSE (NCERT)'} · Class {selectedClass} · {selectedYear}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF] truncate">
              {activeSubject
                ? (language === 'ml' && activeSubject.nameMl ? activeSubject.nameMl : activeSubject.name)
                : 'Subject Chapters'}
            </h1>
          </div>
        </div>

        <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
          <select
            aria-label="Switch class"
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(Number(e.target.value));
              setSelectedSubjectId('');
              setSelectedChapterId('');
            }}
            className="w-full sm:w-32 min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
          >
            {Array.from({ length: 10 }, (_, idx) => idx + 1).map((cls) => (
              <option key={cls} value={cls}>
                Class {cls}
              </option>
            ))}
          </select>

          <select
            aria-label="Switch subject"
            value={activeSubject?.id || ''}
            onChange={(e) => {
              setSelectedSubjectId(e.target.value);
              setSelectedChapterId('');
            }}
            className="w-full sm:w-52 min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
          >
            {classSubjects.length === 0 ? (
              <option value="">No subjects added yet</option>
            ) : (
              classSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Empty Subject State */}
      {!activeSubject ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
            No subjects available for Class {selectedClass} yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-[#A0A8BC] max-w-md mx-auto">
            Once the Owner adds subjects and chapters for Class {selectedClass}, they will appear automatically.
          </p>
          {isOwner && (
            <button
              type="button"
              onClick={() => setRoute('owner')}
              className="btn-3d btn-gradient-primary inline-flex items-center gap-2 px-4 min-h-[40px] text-xs rounded-lg cursor-pointer"
            >
              Manage Subjects & Chapters
            </button>
          )}
        </div>
      ) : !activeChapter ? (
        /* ========================================================== */
        /* MODE 1: CHAPTERS DIRECTORY (Click a chapter to go inside) */
        /* ========================================================== */
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
                {language === 'ml'
                  ? `${activeSubject.name} ചാപ്റ്ററുകൾ`
                  : `${activeSubject.name} Chapters`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                {language === 'ml'
                  ? 'ഏതെങ്കിലും ചാപ്റ്ററിൽ ക്ലിക്ക് ചെയ്ത് അതിലെ വീഡിയോകളും PDF കളും കാണുക'
                  : 'Click on any chapter to open and view all its videos, PDFs, and tests'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/15 text-[#45C8FF] border border-sky-500/30 tabular-nums">
              {subjectChapters.length} {language === 'ml' ? 'ചാപ്റ്ററുകൾ' : 'Chapters'}
            </span>
          </div>

          {subjectChapters.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center space-y-3">
              <FolderOpen className="w-10 h-10 mx-auto text-slate-400 dark:text-[#4F8CFF]/50" />
              <p className="text-sm text-slate-500 dark:text-[#A0A8BC]">
                {language === 'ml'
                  ? `${activeSubject.name} വിഷയത്തിൽ ഇതുവരെ ചാപ്റ്ററുകൾ ചേർത്തിട്ടില്ല.`
                  : `No chapters have been added to ${activeSubject.name} yet.`}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setRoute('owner')}
                  className="btn-3d btn-gradient-primary inline-flex items-center gap-1.5 px-4 min-h-[40px] text-xs rounded-xl cursor-pointer"
                >
                  + Add Chapters in Owner Panel
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {subjectChapters.map((ch) => {
                const done = completedChapterIds.has(ch.id);
                const mats = publishedMaterials.filter((m) => m.chapterId === ch.id);
                const vids = mats.filter((m) => m.materialType === 'video');
                const docs = mats.filter((m) => m.materialType !== 'video');
                const tsts = publishedTests.filter((t) => t.chapterId === ch.id);
                const totalCount = mats.length + tsts.length;

                return (
                  <div
                    key={ch.id}
                    onClick={() => handleSelectChapter(ch.id)}
                    className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] hover:shadow-lg dark:hover:shadow-[#4F8CFF]/10 transition-all duration-200 cursor-pointer"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-sky-500/15 text-[#45C8FF] border border-sky-500/30 flex items-center justify-center font-mono-tabular text-xs font-bold shrink-0">
                            {String(ch.chapterNumber).padStart(2, '0')}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-[#A0A8BC] uppercase tracking-wider">
                            Chapter {ch.chapterNumber}
                          </span>
                        </div>
                        {done && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" />
                            {language === 'ml' ? 'പൂർത്തിയായി' : 'Completed'}
                          </span>
                        )}
                      </div>

                      {ch.thumbnailUrl && (
                        <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-[#4F8CFF]/20">
                          <CloudMediaImg
                            src={ch.thumbnailUrl}
                            alt={ch.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      )}

                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF] leading-snug group-hover:text-[#45C8FF] transition-colors">
                          {language === 'ml' && ch.nameMl ? ch.nameMl : ch.name}
                        </h3>
                        {ch.nameMl && language !== 'ml' && (
                          <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5 line-clamp-1">
                            {ch.nameMl}
                          </div>
                        )}
                        {ch.summary && (
                          <p className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-1.5 line-clamp-2 leading-relaxed">
                            {ch.summary}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 mt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#A0A8BC]">
                        {docs.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#171D30] text-slate-700 dark:text-sky-300 font-medium">
                            <FileText className="w-3 h-3 text-sky-400" />
                            {docs.length} PDF{docs.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {vids.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#171D30] text-slate-700 dark:text-rose-300 font-medium">
                            <Video className="w-3 h-3 text-rose-400" />
                            {vids.length} Video{vids.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {tsts.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#171D30] text-slate-700 dark:text-amber-300 font-medium">
                            <ClipboardList className="w-3 h-3 text-amber-400" />
                            {tsts.length} Test{tsts.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {totalCount === 0 && (
                          <span className="text-[11px] text-slate-400 dark:text-[#A0A8BC]">
                            {language === 'ml' ? 'വിഭവങ്ങൾ ചേർത്തിട്ടില്ല' : '0 resources'}
                          </span>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-[#45C8FF] group-hover:translate-x-1 transition-transform">
                        <span>{language === 'ml' ? 'തുറക്കുക' : 'Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ========================================================== */
        /* MODE 2: INSIDE CHAPTER VIEW (PDFs, Videos, Tests loaded)  */
        /* ========================================================== */
        <div className="space-y-6">
          {/* Top Return Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4 glass-card rounded-2xl border border-sky-400/30">
            <button
              type="button"
              onClick={handleBackToChapters}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 border border-sky-400/40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>
                {language === 'ml'
                  ? `← തിരികെ ${activeSubject.name} ചാപ്റ്ററുകളിലേക്ക്`
                  : `← Back to ${activeSubject.name} Chapters`}
              </span>
            </button>

            {/* Quick Chapter Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-[#A0A8BC] hidden sm:inline">
                {language === 'ml' ? 'ചാപ്റ്റർ മാറ്റുക:' : 'Switch Chapter:'}
              </span>
              <select
                aria-label="Switch chapter"
                value={activeChapter.id}
                onChange={(e) => handleSelectChapter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
              >
                {subjectChapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    Ch {ch.chapterNumber}: {ch.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Chapter Hero Card */}
          <div className="glass-card rounded-2xl p-4 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-[#4F8CFF]/15 pb-5">
              <div className="flex items-start gap-3.5 min-w-0">
                {activeChapter.thumbnailUrl ? (
                  <CloudMediaImg
                    src={activeChapter.thumbnailUrl}
                    alt={activeChapter.name}
                    className="w-16 h-16 rounded-xl object-cover border border-[#45C8FF]/30 shrink-0"
                  />
                ) : (
                  <span className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#4F8CFF]/20 to-[#9B62FF]/20 border border-[#45C8FF]/30 flex items-center justify-center font-mono-tabular text-lg font-bold text-[#45C8FF] shrink-0">
                    {String(activeChapter.chapterNumber).padStart(2, '0')}
                  </span>
                )}
                <div className="space-y-1.5 min-w-0">
                  <div className="text-xs text-slate-500 dark:text-[#45C8FF] tabular-nums">
                    {selectedCurriculum === 'kerala_scert' ? 'Kerala SCERT' : 'CBSE NCERT'} · Class {selectedClass} · {activeSubject.name} · Chapter {activeChapter.chapterNumber}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
                    {language === 'ml' && activeChapter.nameMl ? activeChapter.nameMl : activeChapter.name}
                  </h2>
                  {activeChapter.nameMl && language !== 'ml' && (
                    <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                      {activeChapter.nameMl}
                    </p>
                  )}
                  {activeChapter.textbookEdition && (
                    <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                      Edition: {activeChapter.textbookEdition}
                    </p>
                  )}
                  {activeChapter.summary && (
                    <p className="text-xs text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                      {activeChapter.summary}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => void handleToggleChapterDone()}
                  className={`btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] text-xs font-medium rounded-lg border cursor-pointer flex-1 sm:flex-none ${
                    isActiveChapterCompleted
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-[#4F8CFF]/30 bg-white/70 dark:bg-[#101526]/80 text-slate-700 dark:text-[#F5F7FF] hover:border-[#45C8FF]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isActiveChapterCompleted ? t(language, 'completed') : t(language, 'markCompleted')}</span>
                </button>
                <button
                  type="button"
                  onClick={openAiAssistant}
                  className="btn-3d btn-gradient-purple inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] text-xs rounded-lg cursor-pointer flex-1 sm:flex-none"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#E7C84B]" />
                  <span>Ask AI on Chapter</span>
                </button>
              </div>
            </div>

            {/* Next / Previous Chapter Navigation Pills */}
            <div className="flex items-center justify-between gap-3 text-xs">
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => handleSelectChapter(prevChapter.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#4F8CFF]/20 hover:border-[#45C8FF] text-slate-600 dark:text-[#A0A8BC] hover:text-[#45C8FF] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[140px] sm:max-w-[200px]">
                    Ch {prevChapter.chapterNumber}: {prevChapter.name}
                  </span>
                </button>
              ) : (
                <div />
              )}

              {nextChapter && (
                <button
                  type="button"
                  onClick={() => handleSelectChapter(nextChapter.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#4F8CFF]/20 hover:border-[#45C8FF] text-slate-600 dark:text-[#A0A8BC] hover:text-[#45C8FF] cursor-pointer"
                >
                  <span className="truncate max-w-[140px] sm:max-w-[200px]">
                    Ch {nextChapter.chapterNumber}: {nextChapter.name}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Video Classes in Chapter */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] flex items-center gap-2">
                  <Video className="w-4 h-4 text-rose-400" />
                  <span>
                    {language === 'ml' ? 'വീഡിയോ ക്ലാസുകൾ' : 'Video Classes'} ({chapterVideos.length})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setRoute('videos')}
                  className="min-h-[36px] inline-flex items-center px-1.5 text-xs font-medium text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer shrink-0"
                >
                  {language === 'ml' ? 'വീഡിയോ ക്ലാസ്റൂം തുറക്കുക' : 'Open Video Classroom'}
                </button>
              </div>
              {chapterVideos.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-[#A0A8BC] py-3">
                  {language === 'ml'
                    ? 'ഈ ചാപ്റ്ററിൽ ഇതുവരെ വീഡിയോകൾ ചേർത്തിട്ടില്ല.'
                    : 'No published video classes in this chapter yet.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {chapterVideos.map((vid) => {
                    const prog = progressByMaterial.get(vid.id);
                    return (
                      <button
                        key={vid.id}
                        type="button"
                        onClick={() => {
                          setActiveVideoMaterial(vid);
                          setRoute('videos');
                        }}
                        className="card-lift text-left border border-slate-200 dark:border-[#4F8CFF]/25 rounded-xl overflow-hidden hover:border-[#45C8FF] bg-slate-50/50 dark:bg-[#070912]/60 cursor-pointer"
                      >
                        <div className="aspect-video bg-slate-900 relative overflow-hidden">
                          <CloudMediaImg
                            src={vid.thumbnailUrl || './src/assets/images/video_lecture_thumb_1795801510006.jpg'}
                            fallbackSrc="./src/assets/images/video_lecture_thumb_1795801510006.jpg"
                            alt={vid.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#45C8FF]">
                              <PlayCircle className="w-4 h-4" />
                              Watch Class
                            </span>
                          </div>
                        </div>
                        <div className="p-3.5 space-y-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] line-clamp-1">
                            {vid.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                            {vid.durationSeconds
                              ? `${Math.floor(vid.durationSeconds / 60)}m ${vid.durationSeconds % 60}s`
                              : 'Video Lesson'}
                            {prog?.completed ? ' · Completed' : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Study Library Materials in Chapter (PDFs, Notes, Textbooks) */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#4F8CFF]/15">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-400" />
                  <span>
                    {language === 'ml'
                      ? 'പാഠപുസ്തകങ്ങൾ, PDF നോട്ടുകൾ & പഠന സഹായികൾ'
                      : 'PDF Notes, Textbooks & Study Materials'}{' '}
                    ({chapterDocs.length})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setRoute('library')}
                  className="min-h-[36px] inline-flex items-center px-1.5 text-xs font-medium text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer shrink-0"
                >
                  {language === 'ml' ? 'മുഴുവൻ ലൈബ്രറി' : 'Open Full Library'}
                </button>
              </div>

              {chapterDocs.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-[#A0A8BC] py-3">
                  {language === 'ml'
                    ? 'ഈ ചാപ്റ്ററിൽ ഇതുവരെ PDF കളോ നോട്ടുകളോ ചേർത്തിട്ടില്ല.'
                    : t(language, 'noPublishedMaterials')}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15 border border-slate-200 dark:border-[#4F8CFF]/20 rounded-xl bg-white/40 dark:bg-[#070912]/40">
                  {chapterDocs.map((docItem) => {
                    const prog = progressByMaterial.get(docItem.id);
                    return (
                      <div
                        key={docItem.id}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                            {docItem.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                            {MATERIAL_TYPE_LABELS[docItem.materialType][language]}
                            {docItem.fileSizeBytes
                              ? ` · ${(docItem.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                              : ''}
                            {prog?.lastPage ? ` · Last page ${prog.lastPage}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {user && (
                            <button
                              type="button"
                              onClick={() =>
                                void upsertStudentProgress(user.uid, docItem, {
                                  saved: !(prog?.saved ?? false),
                                })
                              }
                              className={`min-h-[40px] min-w-[40px] flex items-center justify-center p-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                                prog?.saved
                                  ? 'border-[#45C8FF] text-sky-700 dark:text-[#45C8FF] bg-sky-50 dark:bg-[#4F8CFF]/20'
                                  : 'border-slate-200 dark:border-[#4F8CFF]/25 text-slate-500 dark:text-[#A0A8BC] hover:text-[#F5F7FF]'
                              }`}
                              title={prog?.saved ? 'Saved' : 'Save Material'}
                              aria-label={prog?.saved ? 'Saved' : 'Save Material'}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActivePdfMaterial(docItem);
                              setRoute('library');
                            }}
                            className="btn-3d btn-gradient-primary px-3.5 min-h-[40px] text-xs rounded-lg cursor-pointer"
                          >
                            {language === 'ml' ? 'വായിക്കുക' : 'Open Reader'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chapter & Subject Tests */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#4F8CFF]/15">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-amber-400" />
                  <span>
                    {language === 'ml'
                      ? 'ഓൺലൈൻ പരീക്ഷകളും പരിശീലനവും'
                      : 'Online Tests & Practice'}{' '}
                    ({chapterTests.length})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setRoute('tests')}
                  className="min-h-[36px] inline-flex items-center px-1.5 text-xs font-medium text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer shrink-0"
                >
                  {language === 'ml' ? 'എല്ലാ പരീക്ഷകളും' : 'All Tests'}
                </button>
              </div>
              {chapterTests.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-[#A0A8BC] py-2">
                  {language === 'ml'
                    ? 'ഈ ചാപ്റ്ററിൽ ഇതുവരെ പരീക്ഷകൾ ചേർത്തിട്ടില്ല.'
                    : t(language, 'noPublishedTests')}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {chapterTests.map((test) => (
                    <div
                      key={test.id}
                      className="card-lift p-4 border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/40 dark:bg-[#070912]/50 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-[#E7C84B]">
                          {TEST_CATEGORY_LABELS[test.category][language]}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                          {test.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums mt-0.5">
                          {test.questionCount} {language === 'ml' ? 'ചോദ്യങ്ങൾ' : 'questions'} · {test.totalMarks} {language === 'ml' ? 'മാർക്ക്' : 'marks'} · {test.durationMinutes} min
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTestToTake(test);
                          setRoute('tests');
                        }}
                        className="btn-3d btn-gradient-primary inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs rounded-lg shrink-0 cursor-pointer"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>{language === 'ml' ? 'ആരംഭിക്കുക' : 'Start'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Return Action */}
            <div className="pt-4 border-t border-slate-100 dark:border-[#4F8CFF]/15 flex justify-center">
              <button
                type="button"
                onClick={handleBackToChapters}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#4F8CFF]/30 bg-white/60 dark:bg-[#171D30]/80 text-slate-700 dark:text-[#F5F7FF] hover:border-[#45C8FF] hover:text-[#45C8FF] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>
                  {language === 'ml'
                    ? `← തിരികെ എല്ലാ ${activeSubject.name} ചാപ്റ്ററുകളിലേക്കും`
                    : `← Back to All ${activeSubject.name} Chapters`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
