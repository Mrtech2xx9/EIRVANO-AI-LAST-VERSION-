import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  ClipboardList,
  FileText,
  GraduationCap,
  PlayCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';
import { CurriculumId } from '../types';

const CLASS_GROUPS: { label: string; subtitle: string; numbers: number[] }[] = [
  {
    label: 'Lower Primary (LP)',
    subtitle: 'Foundational literacy, numeracy & environmental awareness',
    numbers: [1, 2, 3, 4],
  },
  {
    label: 'Upper Primary (UP)',
    subtitle: 'Core Mathematics, Basic Science, Social Science & Languages',
    numbers: [5, 6, 7],
  },
  {
    label: 'High School (HS)',
    subtitle: 'Physics, Chemistry, Biology, Mathematics & Board Preparation',
    numbers: [8, 9, 10],
  },
];

export function ClassSelectView() {
  const {
    language,
    selectedCurriculum,
    setSelectedCurriculum,
    selectedYear,
    setSelectedYear,
    selectedClass,
    setSelectedClass,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedChapterId,
    setSelectedChapterId,
    academicYears,
    subjects,
    chapters,
    setRoute,
  } = useApp();

  const availableYears = useMemo(
    () => academicYears.filter((y) => y.curriculumId === selectedCurriculum),
    [academicYears, selectedCurriculum]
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

  const classStats = useMemo(() => {
    const map = new Map<number, { subjectCount: number; chapterCount: number }>();
    for (let n = 1; n <= 10; n++) {
      const subCount = subjects.filter(
        (s) => s.curriculumId === selectedCurriculum && s.classNumber === n
      ).length;
      const chapCount = chapters.filter(
        (ch) => ch.curriculumId === selectedCurriculum && ch.classNumber === n
      ).length;
      map.set(n, { subjectCount: subCount, chapterCount: chapCount });
    }
    return map;
  }, [subjects, chapters, selectedCurriculum]);

  const handleOpenClass = (clsNumber: number) => {
    setSelectedClass(clsNumber);
    setRoute('subjects');
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Breadcrumb & Page Return */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#A0A8BC]">
          <button
            type="button"
            onClick={() => setRoute('home')}
            className="min-h-[36px] inline-flex items-center hover:text-slate-900 dark:hover:text-[#45C8FF] cursor-pointer"
          >
            {t(language, 'navHome')}
          </button>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="font-medium text-slate-900 dark:text-[#F5F7FF]">
            {t(language, 'selectClass')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setRoute('home')}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/60 dark:bg-[#171D30]/80 text-slate-700 dark:text-[#F5F7FF] hover:border-[#45C8FF]/50 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Introduction</span>
        </button>
      </nav>

      {/* Page Title */}
      <div className="space-y-1.5 max-w-2xl">
        <div className="text-xs font-semibold text-sky-700 dark:text-[#45C8FF]">
          Step 1 · Select Curriculum & Class
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          {language === 'ml'
            ? 'പാഠ്യപദ്ധതിയും ക്ലാസും തിരഞ്ഞെടുക്കുക'
            : 'Choose Your Curriculum & Class'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-[#A0A8BC]">
          Use the guided selector below to choose your Curriculum, Class, Subject, and Chapter added by the Owner, or select any Class card from 1 to 10.
        </p>
      </div>

      {/* Dynamic Guided Step-by-Step Selector */}
      <section className="glass-card rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-[#4F8CFF]/15 pb-3.5">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
              {language === 'ml' ? 'വേഗത്തിലുള്ള സിലബസ് തിരഞ്ഞെടുക്കൽ' : 'Guided Syllabus Selector'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
              Curriculum → Academic Year → Class → Subject → Chapter
            </p>
          </div>
          <span className="text-xs font-medium text-sky-700 dark:text-[#45C8FF] tabular-nums">
            Class {selectedClass} · {classSubjects.length} subjects
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <label className="block space-y-1.5 min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-[#A0A8BC]">
              1. Curriculum
            </span>
            <select
              value={selectedCurriculum}
              onChange={(e) => setSelectedCurriculum(e.target.value as CurriculumId)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] focus:outline-2 focus:outline-[#45C8FF]"
            >
              <option value="kerala_scert">Kerala State (SCERT)</option>
              <option value="cbse_ncert">CBSE (NCERT)</option>
            </select>
          </label>

          <label className="block space-y-1.5 min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-[#A0A8BC]">
              2. Academic Year
            </span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] tabular-nums focus:outline-2 focus:outline-[#45C8FF]"
            >
              {availableYears.map((y) => (
                <option key={y.id} value={y.label}>
                  {y.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-[#A0A8BC]">
              3. Class
            </span>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] tabular-nums focus:outline-2 focus:outline-[#45C8FF]"
            >
              {Array.from({ length: 10 }, (_, idx) => idx + 1).map((n) => (
                <option key={n} value={n}>
                  Class {n}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-[#A0A8BC]">
              4. Subject
            </span>
            <select
              value={activeSubject?.id || ''}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] focus:outline-2 focus:outline-[#45C8FF]"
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
          </label>

          <label className="block space-y-1.5 min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-[#A0A8BC]">
              5. Chapter
            </span>
            <select
              value={activeChapter?.id || ''}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-slate-50 dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] focus:outline-2 focus:outline-[#45C8FF]"
            >
              {subjectChapters.length === 0 ? (
                <option value="">No chapters added yet</option>
              ) : (
                subjectChapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    Ch {ch.chapterNumber}: {ch.name}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>

        {/* Direct Destination Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setRoute('subjects')}
            className="btn-3d btn-gradient-primary inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs rounded-xl cursor-pointer flex-1 sm:flex-none"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>View Class {selectedClass} Subjects</span>
          </button>
          <button
            type="button"
            onClick={() => setRoute('explore')}
            className="btn-3d inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#101526]/80 text-slate-800 dark:text-[#F5F7FF] hover:border-[#45C8FF] cursor-pointer flex-1 sm:flex-none"
          >
            <span>Open Chapter Workspace</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => setRoute('videos')}
            className="btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/60 dark:bg-[#101526]/70 text-slate-700 dark:text-[#A0A8BC] hover:text-[#45C8FF] cursor-pointer"
          >
            <PlayCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Videos</span>
          </button>
          <button
            type="button"
            onClick={() => setRoute('library')}
            className="btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/60 dark:bg-[#101526]/70 text-slate-700 dark:text-[#A0A8BC] hover:text-[#45C8FF] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>Library</span>
          </button>
          <button
            type="button"
            onClick={() => setRoute('tests')}
            className="btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 bg-white/60 dark:bg-[#101526]/70 text-slate-700 dark:text-[#A0A8BC] hover:text-[#E7C84B] cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span>Tests</span>
          </button>
        </div>
      </section>

      {/* Class 1–10 Grouped Cards */}
      <div className="space-y-8">
        {CLASS_GROUPS.map((group) => (
          <section key={group.label} className="space-y-3.5">
            <div className="space-y-0.5">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                {group.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">{group.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {group.numbers.map((clsNumber) => {
                const stats = classStats.get(clsNumber) || { subjectCount: 0, chapterCount: 0 };
                const active = selectedClass === clsNumber;
                return (
                  <button
                    key={clsNumber}
                    type="button"
                    onClick={() => handleOpenClass(clsNumber)}
                    className={`glass-card card-lift group text-left p-5 rounded-xl transition-all cursor-pointer flex flex-col justify-between gap-4 min-h-[124px] ${
                      active
                        ? 'ring-2 ring-sky-700 dark:ring-[#45C8FF] border-sky-700 dark:border-[#45C8FF]'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                          {selectedCurriculum === 'kerala_scert' ? 'Kerala SCERT' : 'CBSE NCERT'}
                        </div>
                        <div className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF] mt-0.5 tabular-nums">
                          Class {clsNumber}
                        </div>
                      </div>
                      <GraduationCap className="w-5 h-5 text-sky-700 dark:text-[#45C8FF] shrink-0" />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#4F8CFF]/15 text-xs">
                      <span className="text-slate-600 dark:text-[#A0A8BC] tabular-nums">
                        {stats.subjectCount} subjects · {stats.chapterCount} chapters
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-[#45C8FF] shrink-0">
                        Subjects
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
