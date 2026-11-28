import React, { useMemo } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ClipboardList,
  FileText,
  LogIn,
  PlayCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { upsertStudentProgress } from '../lib/firestoreService';

export function StudentDashboardView() {
  const {
    user,
    userProfile,
    signInWithGoogle,
    materials,
    chapters,
    subjects,
    studentProgress,
    completedChapters,
    testAttempts,
    setSelectedCurriculum,
    setSelectedClass,
    setSelectedSubjectId,
    setSelectedChapterId,
    setActiveVideoMaterial,
    setActivePdfMaterial,
    setRoute,
  } = useApp();

  const publishedMaterials = useMemo(
    () => materials.filter((m) => m.status === 'published'),
    [materials]
  );

  const materialMap = useMemo(
    () => new Map(publishedMaterials.map((m) => [m.id, m])),
    [publishedMaterials]
  );

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const chapterMap = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters]);

  const watchedVideos = useMemo(
    () =>
      studentProgress.filter(
        (p) => p.materialType === 'video' && materialMap.has(p.materialId)
      ),
    [studentProgress, materialMap]
  );

  const viewedPdfs = useMemo(
    () =>
      studentProgress.filter(
        (p) => p.materialType !== 'video' && materialMap.has(p.materialId)
      ),
    [studentProgress, materialMap]
  );

  const savedMaterials = useMemo(
    () => studentProgress.filter((p) => p.saved && materialMap.has(p.materialId)),
    [studentProgress, materialMap]
  );

  const completedVideosCount = watchedVideos.filter((v) => v.completed).length;

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-3 sm:px-6 py-12 sm:py-16">
        <div className="glass-card rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Student Learning Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#A0A8BC] max-w-md mx-auto">
            Sign in to synchronize your watched videos, PDF last-read pages, completed chapters, saved materials, and online test scores across all your devices.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="btn-3d btn-gradient-primary inline-flex items-center gap-2 px-5 min-h-[44px] text-sm rounded-xl cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-sky-700 dark:text-[#45C8FF]">
            My Learning · Synced across devices
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF] mt-0.5">
            Welcome back, {userProfile?.displayName || user.displayName || 'Student'}
          </h1>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-card card-lift rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">Completed Videos</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-[#45C8FF] mt-1 tabular-nums">
            {completedVideosCount}
          </div>
        </div>
        <div className="glass-card card-lift rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">Recently Viewed PDFs</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-[#4F8CFF] mt-1 tabular-nums">
            {viewedPdfs.length}
          </div>
        </div>
        <div className="glass-card card-lift rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">Completed Chapters</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-[#A855F7] mt-1 tabular-nums">
            {completedChapters.length}
          </div>
        </div>
        <div className="glass-card card-lift rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">Tests Completed</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-[#E7C84B] mt-1 tabular-nums">
            {testAttempts.length}
          </div>
        </div>
      </div>

      {/* Continue Watching & Recently Watched */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center gap-2">
            <PlayCircle className="w-4 h-4 text-sky-600 dark:text-[#45C8FF]" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
              Continue Watching & Watched Videos
            </h2>
          </div>
          {watchedVideos.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-[#A0A8BC]">
              No video history yet. Start a lesson in Video Classes.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
              {watchedVideos.map((v) => {
                const mat = materialMap.get(v.materialId);
                if (!mat) return null;
                return (
                  <button
                    key={v.materialId}
                    type="button"
                    onClick={() => {
                      setSelectedCurriculum(mat.curriculumId);
                      setSelectedClass(mat.classNumber);
                      setSelectedSubjectId(mat.subjectId);
                      setSelectedChapterId(mat.chapterId);
                      setActiveVideoMaterial(mat);
                      setRoute('videos');
                    }}
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#101526]/70 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                        {mat.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                        Class {mat.classNumber} ·{' '}
                        {v.completed
                          ? 'Completed'
                          : v.lastPositionSeconds
                          ? `Paused at ${Math.floor(v.lastPositionSeconds / 60)}m ${v.lastPositionSeconds % 60}s`
                          : 'Started'}
                      </div>
                    </div>
                    {v.completed && <CheckCircle2 className="w-4 h-4 text-emerald-500 dark:text-[#45C8FF] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Recently Viewed PDFs */}
        <div className="glass-card rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-600 dark:text-[#4F8CFF]" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
              Recently Viewed PDFs & Notes
            </h2>
          </div>
          {viewedPdfs.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-[#A0A8BC]">
              No PDF reading history yet. Open any document in Study Library.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
              {viewedPdfs.map((p) => {
                const mat = materialMap.get(p.materialId);
                if (!mat) return null;
                return (
                  <button
                    key={p.materialId}
                    type="button"
                    onClick={() => {
                      setSelectedCurriculum(mat.curriculumId);
                      setSelectedClass(mat.classNumber);
                      setSelectedSubjectId(mat.subjectId);
                      setSelectedChapterId(mat.chapterId);
                      setActivePdfMaterial(mat);
                      setRoute('library');
                    }}
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#101526]/70 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                        {mat.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                        Class {mat.classNumber}
                        {p.lastPage ? ` · Resume at Page ${p.lastPage}${p.totalPages ? ` of ${p.totalPages}` : ''}` : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Saved Materials & Completed Chapters */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-sky-600 dark:text-[#45C8FF]" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
              Saved Materials ({savedMaterials.length})
            </h2>
          </div>
          {savedMaterials.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-[#A0A8BC]">
              Bookmark notes, textbooks, or question papers to access them quickly here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
              {savedMaterials.map((item) => {
                const mat = materialMap.get(item.materialId);
                if (!mat) return null;
                return (
                  <div key={item.materialId} className="px-4 py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActivePdfMaterial(mat);
                        setRoute(mat.materialType === 'video' ? 'videos' : 'library');
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                        {mat.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                        Class {mat.classNumber}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void upsertStudentProgress(user.uid, mat, { saved: false })}
                      className="text-xs text-slate-500 dark:text-[#A0A8BC] hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="glass-card rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[#A855F7]" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
              Completed Chapters ({completedChapters.length})
            </h2>
          </div>
          {completedChapters.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-[#A0A8BC]">
              Mark chapters as completed while studying to track your syllabus progress.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
              {completedChapters.map((cc) => {
                const ch = chapterMap.get(cc.chapterId);
                const sub = subjectMap.get(cc.subjectId);
                return (
                  <button
                    key={cc.chapterId}
                    type="button"
                    onClick={() => {
                      setSelectedCurriculum(cc.curriculumId);
                      setSelectedClass(cc.classNumber);
                      setSelectedSubjectId(cc.subjectId);
                      setSelectedChapterId(cc.chapterId);
                      setRoute('explore');
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-[#101526]/70 transition-colors cursor-pointer"
                  >
                    <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF]">
                      {ch ? `Chapter ${ch.chapterNumber}: ${ch.name}` : cc.chapterId}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                      Class {cc.classNumber} {sub ? `· ${sub.name}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Test Results */}
      <section className="glass-card rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-amber-600 dark:text-[#E7C84B]" />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
            Test Results ({testAttempts.length})
          </h2>
        </div>
        {testAttempts.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 dark:text-[#A0A8BC]">
            You have not submitted any online tests yet.
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
              {testAttempts.map((att, idx) => (
                <div key={att.id || idx} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                      {att.testTitle}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                      Class {att.classNumber}
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular shrink-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      {att.score}/{att.totalMarks}
                    </div>
                    <div className="text-xs text-sky-700 dark:text-[#45C8FF]">{att.percentage}%</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-[#4F8CFF]/20 text-xs text-slate-500 dark:text-[#A0A8BC]">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium">Test Name</th>
                    <th className="text-left px-4 py-3 font-medium">Class</th>
                    <th className="text-right px-4 py-3 font-medium">Score</th>
                    <th className="text-right px-4 py-3 font-medium">Percentage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                  {testAttempts.map((att, idx) => (
                    <tr key={att.id || idx}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-[#F5F7FF]">
                        {att.testTitle}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-[#A0A8BC] tabular-nums">
                        Class {att.classNumber}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-900 dark:text-[#F5F7FF]">
                        {att.score}/{att.totalMarks}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-sky-700 dark:text-[#45C8FF]">
                        {att.percentage}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
