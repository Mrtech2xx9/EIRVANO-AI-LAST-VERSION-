import React, { useMemo } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  PlayCircle,
  Sparkles,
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

  const activeChapter = useMemo(
    () => subjectChapters.find((ch) => ch.id === selectedChapterId) || subjectChapters[0] || null,
    [subjectChapters, selectedChapterId]
  );

  const chapterMaterials = useMemo(
    () =>
      publishedMaterials.filter(
        (m) =>
          m.curriculumId === selectedCurriculum &&
          m.classNumber === selectedClass &&
          m.subjectId === (activeSubject?.id || '') &&
          (!activeChapter || m.chapterId === activeChapter.id)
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
          (!test.chapterId || !activeChapter || test.chapterId === activeChapter.id)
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
              <span className="font-medium text-slate-900 dark:text-[#F5F7FF] truncate max-w-[180px] sm:max-w-none">
                {language === 'ml' && activeSubject.nameMl ? activeSubject.nameMl : activeSubject.name}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRoute('subjects')}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/60 dark:bg-[#171D30]/80 text-slate-700 dark:text-[#F5F7FF] hover:border-[#45C8FF]/50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Subjects</span>
          </button>
        </div>
      </nav>

      {/* Subject Context Banner + Quick Subject Switcher */}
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
              Step 3 of 3 · {selectedCurriculum === 'kerala_scert' ? 'Kerala State (SCERT)' : 'CBSE (NCERT)'} · Class {selectedClass} · {selectedYear}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF] truncate">
              {activeSubject
                ? `${language === 'ml' && activeSubject.nameMl ? activeSubject.nameMl : activeSubject.name} — Chapters & Study`
                : 'Subject Chapters'}
            </h1>
          </div>
        </div>

        <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
          <select
            aria-label="Switch subject"
            value={activeSubject?.id || ''}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="w-full sm:w-56 min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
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
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Chapter List */}
          <div className="lg:col-span-4 glass-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#4F8CFF]/15 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                {activeSubject.name} Chapters
              </h2>
              <span className="text-xs text-slate-500 dark:text-[#45C8FF] tabular-nums">
                {subjectChapters.length} total
              </span>
            </div>
            {subjectChapters.length === 0 ? (
              <div className="p-6 text-center space-y-2 text-sm text-slate-500 dark:text-[#A0A8BC]">
                <p>No chapters have been added to {activeSubject.name} yet.</p>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setRoute('owner')}
                    className="text-xs font-semibold text-[#45C8FF] hover:underline cursor-pointer"
                  >
                    + Add Chapter in Owner Panel
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15 max-h-[320px] lg:max-h-[580px] overflow-y-auto">
                {subjectChapters.map((ch) => {
                  const isSelected = activeChapter?.id === ch.id;
                  const done = completedChapterIds.has(ch.id);
                  const count = publishedMaterials.filter((m) => m.chapterId === ch.id).length;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChapterId(ch.id)}
                      className={`w-full text-left px-4 py-3 min-h-[44px] flex items-start gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-50/80 dark:bg-[#4F8CFF]/20 border-l-2 border-[#45C8FF]'
                          : 'hover:bg-slate-50 dark:hover:bg-[#171D30]/70'
                      }`}
                    >
                      {ch.thumbnailUrl ? (
                        <CloudMediaImg
                          src={ch.thumbnailUrl}
                          alt={ch.name}
                          className="w-10 h-10 rounded-lg object-cover border border-[#4F8CFF]/25 shrink-0"
                        />
                      ) : (
                        <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-[#45C8FF] pt-0.5 shrink-0">
                          {String(ch.chapterNumber).padStart(2, '0')}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] leading-snug">
                          {language === 'ml' && ch.nameMl ? ch.nameMl : ch.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-1 flex items-center gap-2 tabular-nums">
                          <span>Ch {ch.chapterNumber} · {count} resources</span>
                        </div>
                      </div>
                      {done && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Chapter Materials & Tests */}
          <div className="lg:col-span-8 space-y-6">
            {!activeChapter ? (
              <div className="glass-card rounded-2xl p-8 text-center space-y-2 text-sm text-slate-500 dark:text-[#A0A8BC]">
                <p className="font-medium text-slate-800 dark:text-[#F5F7FF]">
                  Select or add a chapter to view video lessons, PDF notes, and tests.
                </p>
                <p className="text-xs">
                  Chapters added by the Owner appear instantly in the chapter list and dropdowns.
                </p>
              </div>
            ) : (
              <div className="glass-card rounded-2xl p-4 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-[#4F8CFF]/15 pb-5">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {activeChapter.thumbnailUrl && (
                      <CloudMediaImg
                        src={activeChapter.thumbnailUrl}
                        alt={activeChapter.name}
                        className="w-16 h-16 rounded-xl object-cover border border-[#45C8FF]/30 shrink-0"
                      />
                    )}
                    <div className="space-y-1.5 min-w-0">
                      <div className="text-xs text-slate-500 dark:text-[#45C8FF] tabular-nums">
                        {selectedCurriculum === 'kerala_scert' ? 'Kerala SCERT' : 'CBSE NCERT'} · Class {selectedClass} · {activeSubject.name} · Chapter {activeChapter.chapterNumber}
                      </div>
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
                        {language === 'ml' && activeChapter.nameMl ? activeChapter.nameMl : activeChapter.name}
                      </h3>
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

                {/* Video Classes in Chapter */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      Video Classes ({chapterVideos.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => setRoute('videos')}
                      className="min-h-[36px] inline-flex items-center px-1.5 text-xs font-medium text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer shrink-0"
                    >
                      Open Video Classroom
                    </button>
                  </div>
                  {chapterVideos.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-[#A0A8BC] py-3">
                      No published video classes in this chapter yet.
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

                {/* Study Library Materials in Chapter */}
                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      PDF Notes, Textbooks & Study Materials ({chapterDocs.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => setRoute('library')}
                      className="min-h-[36px] inline-flex items-center px-1.5 text-xs font-medium text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer shrink-0"
                    >
                      Open Full Library
                    </button>
                  </div>

                  {chapterDocs.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-[#A0A8BC] py-3">
                      {t(language, 'noPublishedMaterials')}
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
                                Open Reader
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
                    <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      Online Tests & Practice ({chapterTests.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => setRoute('tests')}
                      className="min-h-[36px] inline-flex items-center px-1.5 text-xs font-medium text-sky-700 dark:text-[#45C8FF] hover:underline cursor-pointer shrink-0"
                    >
                      All Tests
                    </button>
                  </div>
                  {chapterTests.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-[#A0A8BC] py-2">
                      {t(language, 'noPublishedTests')}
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
                              {test.questionCount} questions · {test.totalMarks} marks · {test.durationMinutes} min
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
                            <span>Start</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
