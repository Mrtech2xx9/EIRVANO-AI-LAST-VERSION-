import React, { useMemo } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';
import { SubjectIcon } from './SubjectIcon';

export function SubjectSelectView() {
  const {
    language,
    isOwner,
    selectedCurriculum,
    selectedYear,
    selectedClass,
    selectedSubjectId,
    setSelectedSubjectId,
    setSelectedChapterId,
    subjects,
    chapters,
    materials,
    tests,
    setRoute,
  } = useApp();

  const boardLabel =
    selectedCurriculum === 'kerala_scert' ? t(language, 'keralaBoard') : t(language, 'cbseBoard');

  const classSubjects = useMemo(
    () =>
      subjects.filter(
        (s) => s.curriculumId === selectedCurriculum && s.classNumber === selectedClass
      ),
    [subjects, selectedCurriculum, selectedClass]
  );

  const publishedMaterials = useMemo(
    () => materials.filter((m) => m.status === 'published'),
    [materials]
  );

  const publishedTests = useMemo(
    () => tests.filter((tst) => tst.status === 'published'),
    [tests]
  );

  const totalChapters = useMemo(
    () =>
      chapters.filter(
        (ch) => ch.curriculumId === selectedCurriculum && ch.classNumber === selectedClass
      ).length,
    [chapters, selectedCurriculum, selectedClass]
  );

  const handleOpenSubject = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedChapterId('');
    setRoute('explore');
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8">
      {/* Breadcrumb */}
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
            {t(language, 'navClasses')}
          </button>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="font-medium text-slate-900 dark:text-[#F5F7FF] tabular-nums">
            Class {selectedClass} Subjects
          </span>
        </div>

        <button
          type="button"
          onClick={() => setRoute('classes')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/60 dark:bg-[#171D30]/80 text-slate-700 dark:text-[#F5F7FF] hover:border-[#45C8FF]/50 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Change Class</span>
        </button>
      </nav>

      {/* Class Overview Header */}
      <div className="glass-card rounded-2xl p-5 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-sky-700 dark:text-[#45C8FF] tabular-nums">
            Step 2 of 3 · {boardLabel} · {selectedYear}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
            Class {selectedClass} — {t(language, 'selectSubject')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#A0A8BC]">
            Select a subject below to explore all Owner-added chapters, video classes, PDF notes, and tests.
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs text-slate-600 dark:text-[#A0A8BC] tabular-nums">
          <div>
            <div className="font-display text-xl font-bold text-slate-900 dark:text-[#45C8FF]">
              {classSubjects.length}
            </div>
            <div>Subjects</div>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-[#4F8CFF]/20" />
          <div>
            <div className="font-display text-xl font-bold text-slate-900 dark:text-[#E7C84B]">
              {totalChapters}
            </div>
            <div>Chapters</div>
          </div>
        </div>
      </div>

      {/* Subject Grid */}
      {classSubjects.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm font-medium text-slate-700 dark:text-[#F5F7FF]">
            No subjects have been added for Class {selectedClass} in {boardLabel} yet.
          </p>
          <p className="text-xs text-slate-500 dark:text-[#A0A8BC] max-w-md mx-auto">
            Subjects created by the Owner in Subject Management will automatically appear here in real time.
          </p>
          {isOwner && (
            <button
              type="button"
              onClick={() => setRoute('owner')}
              className="btn-3d btn-gradient-primary inline-flex items-center gap-2 px-4 min-h-[40px] text-xs rounded-lg cursor-pointer"
            >
              Add Subjects in Owner Panel
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {classSubjects.map((sub) => {
            const subChapCount = chapters.filter((c) => c.subjectId === sub.id).length;
            const subMatCount = publishedMaterials.filter((m) => m.subjectId === sub.id).length;
            const subTestCount = publishedTests.filter((tst) => tst.subjectId === sub.id).length;
            const active = selectedSubjectId === sub.id;

            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => handleOpenSubject(sub.id)}
                className={`glass-card card-lift group text-left p-5 rounded-2xl transition-all cursor-pointer flex flex-col justify-between gap-4 min-h-[144px] ${
                  active ? 'ring-2 ring-sky-700 dark:ring-[#45C8FF]' : ''
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <SubjectIcon
                    iconName={sub.iconName}
                    imageUrl={sub.imageUrl}
                    alt={sub.name}
                    className="w-5 h-5"
                    boxClassName="w-11 h-11 rounded-xl"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                      {sub.code || 'SUB'} · {sub.medium || 'English'}
                    </div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                      {language === 'ml' && sub.nameMl ? sub.nameMl : sub.name}
                    </h2>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15 text-xs">
                  <span className="text-slate-600 dark:text-[#A0A8BC] tabular-nums">
                    {subChapCount} chapters · {subMatCount} materials · {subTestCount} tests
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-[#45C8FF] shrink-0">
                    Chapters
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
