import React, { useMemo, useState } from 'react';
import { Book, FileText, GraduationCap, PlayCircle, Search, ClipboardList, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MATERIAL_TYPE_LABELS } from '../types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const {
    classes,
    subjects,
    chapters,
    materials,
    tests,
    language,
    setSelectedCurriculum,
    setSelectedClass,
    setSelectedSubjectId,
    setSelectedChapterId,
    setRoute,
    setActiveVideoMaterial,
    setActivePdfMaterial,
    setActiveTestToTake,
  } = useApp();

  const [queryText, setQueryText] = useState('');

  const publishedMaterials = useMemo(
    () => materials.filter((m) => m.status === 'published'),
    [materials]
  );

  const publishedTests = useMemo(
    () => tests.filter((t) => t.status === 'published'),
    [tests]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const chapterMap = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters]);

  const results = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return { classes: [], subjects: [], chapters: [], materials: [], tests: [] };

    const matchedClasses = classes
      .filter((c) => c.name.toLowerCase().includes(q) || String(c.classNumber) === q)
      .slice(0, 6);

    const matchedSubjects = subjects
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.nameMl && s.nameMl.toLowerCase().includes(q)) ||
          (s.code && s.code.toLowerCase().includes(q))
      )
      .slice(0, 8);

    const matchedChapters = chapters
      .filter(
        (ch) =>
          ch.name.toLowerCase().includes(q) ||
          (ch.nameMl && ch.nameMl.toLowerCase().includes(q))
      )
      .slice(0, 10);

    const matchedMaterials = publishedMaterials
      .filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          (m.description && m.description.toLowerCase().includes(q)) ||
          (m.chapterName && m.chapterName.toLowerCase().includes(q)) ||
          MATERIAL_TYPE_LABELS[m.materialType].en.toLowerCase().includes(q)
      )
      .slice(0, 12);

    const matchedTests = publishedTests
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q))
      )
      .slice(0, 8);

    return {
      classes: matchedClasses,
      subjects: matchedSubjects,
      chapters: matchedChapters,
      materials: matchedMaterials,
      tests: matchedTests,
    };
  }, [queryText, classes, subjects, chapters, publishedMaterials, publishedTests]);

  if (!open) return null;

  const boardName = (id: string) => (id === 'kerala_scert' ? 'Kerala SCERT' : 'CBSE NCERT');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 dark:bg-[#070912]/80 backdrop-blur-sm flex items-start justify-center p-2.5 sm:p-4 sm:pt-16">
      <div className="w-full max-w-3xl bg-white dark:bg-[#101526]/95 backdrop-blur-xl border border-slate-200 dark:border-[#4F8CFF]/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] sm:max-h-[82vh]">
        <div className="flex items-center gap-2.5 px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-[#4F8CFF]/20">
          <Search className="w-4 h-4 text-slate-400 dark:text-[#45C8FF] shrink-0" />
          <input
            type="text"
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search classes, subjects, chapters, videos, PDFs, tests..."
            className="flex-1 min-w-0 bg-transparent min-h-[40px] text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A0A8BC]/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#A0A8BC] hover:bg-slate-100 dark:hover:bg-[#171D30] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-5">
          {!queryText.trim() && (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
              Type a keyword such as <span className="font-medium text-slate-800 dark:text-[#45C8FF]">Mathematics</span>,{' '}
              <span className="font-medium text-slate-800 dark:text-[#45C8FF]">Class 10</span>,{' '}
              <span className="font-medium text-slate-800 dark:text-[#45C8FF]">Physics</span>, or{' '}
              <span className="font-medium text-slate-800 dark:text-[#45C8FF]">Worksheet</span>.
            </div>
          )}

          {queryText.trim() &&
            results.classes.length === 0 &&
            results.subjects.length === 0 &&
            results.chapters.length === 0 &&
            results.materials.length === 0 &&
            results.tests.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
                No published educational content matched "{queryText}".
              </div>
            )}

          {results.materials.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-[#45C8FF]">
                Published Videos & Study Library
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15 border border-slate-200 dark:border-[#4F8CFF]/20 rounded-xl bg-slate-50/40 dark:bg-[#171D30]/60">
                {results.materials.map((m) => {
                  const sub = subjectMap.get(m.subjectId);
                  const ch = chapterMap.get(m.chapterId);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedCurriculum(m.curriculumId);
                        setSelectedClass(m.classNumber);
                        setSelectedSubjectId(m.subjectId);
                        setSelectedChapterId(m.chapterId);
                        if (m.materialType === 'video') {
                          setActiveVideoMaterial(m);
                          setRoute('videos');
                        } else {
                          setActivePdfMaterial(m);
                          setRoute('library');
                        }
                        onClose();
                      }}
                      className="w-full text-left px-3.5 py-2.5 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-[#101526]/80 transition-colors cursor-pointer"
                    >
                      {m.materialType === 'video' ? (
                        <PlayCircle className="w-4 h-4 text-sky-600 dark:text-[#45C8FF] mt-0.5 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-emerald-600 dark:text-[#4F8CFF] mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                          {m.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                          {MATERIAL_TYPE_LABELS[m.materialType][language]} · {boardName(m.curriculumId)} · Class {m.classNumber}
                          {sub ? ` · ${sub.name}` : ''}
                          {ch ? ` · Ch ${ch.chapterNumber}: ${ch.name}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {results.tests.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-[#E7C84B]">
                Published Online Tests
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15 border border-slate-200 dark:border-[#4F8CFF]/20 rounded-xl bg-slate-50/40 dark:bg-[#171D30]/60">
                {results.tests.map((test) => {
                  const sub = subjectMap.get(test.subjectId);
                  return (
                    <button
                      key={test.id}
                      type="button"
                      onClick={() => {
                        setSelectedCurriculum(test.curriculumId);
                        setSelectedClass(test.classNumber);
                        setSelectedSubjectId(test.subjectId);
                        setActiveTestToTake(test);
                        setRoute('tests');
                        onClose();
                      }}
                      className="w-full text-left px-3.5 py-2.5 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-[#101526]/80 transition-colors cursor-pointer"
                    >
                      <ClipboardList className="w-4 h-4 text-amber-600 dark:text-[#E7C84B] mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                          {test.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5 tabular-nums">
                          {boardName(test.curriculumId)} · Class {test.classNumber}
                          {sub ? ` · ${sub.name}` : ''} · {test.totalMarks} Marks · {test.durationMinutes} min
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {results.chapters.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-[#A855F7]">Chapters</h3>
              <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15 border border-slate-200 dark:border-[#4F8CFF]/20 rounded-xl bg-slate-50/40 dark:bg-[#171D30]/60">
                {results.chapters.map((ch) => {
                  const sub = subjectMap.get(ch.subjectId);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedCurriculum(ch.curriculumId);
                        setSelectedClass(ch.classNumber);
                        setSelectedSubjectId(ch.subjectId);
                        setSelectedChapterId(ch.id);
                        setRoute('explore');
                        onClose();
                      }}
                      className="w-full text-left px-3.5 py-2.5 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-[#101526]/80 transition-colors cursor-pointer"
                    >
                      <Book className="w-4 h-4 text-slate-500 dark:text-[#A855F7] mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                          Chapter {ch.chapterNumber}: {ch.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                          {boardName(ch.curriculumId)} · Class {ch.classNumber}
                          {sub ? ` · ${sub.name}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {results.subjects.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-[#4F8CFF]">Subjects</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {results.subjects.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelectedCurriculum(sub.curriculumId);
                      setSelectedClass(sub.classNumber);
                      setSelectedSubjectId(sub.id);
                      setRoute('explore');
                      onClose();
                    }}
                    className="text-left px-3.5 py-2.5 border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/40 dark:bg-[#171D30]/60 rounded-xl hover:border-[#45C8FF]/50 transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF]">
                      {sub.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                      {boardName(sub.curriculumId)} · Class {sub.classNumber}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {results.classes.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-[#45C8FF]">Classes</h3>
              <div className="flex flex-wrap gap-2">
                {results.classes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCurriculum(c.curriculumId);
                      setSelectedClass(c.classNumber);
                      setRoute('subjects');
                      onClose();
                    }}
                    className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-[#4F8CFF]/25 bg-slate-50/50 dark:bg-[#171D30]/70 text-slate-800 dark:text-[#F5F7FF] rounded-lg hover:border-[#45C8FF] cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-sky-600 dark:text-[#45C8FF]" />
                    <span>
                      {boardName(c.curriculumId)} · {c.name}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
