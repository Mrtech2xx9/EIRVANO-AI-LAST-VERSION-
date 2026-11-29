import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isCloudFileUrl, useCloudFileUrl } from '../lib/cloudFileStorage';
import { extractDriveDownloadUrl, extractDriveViewUrl, isDriveUrl } from '../lib/googleDriveService';
import { upsertStudentProgress } from '../lib/firestoreService';
import { sortMaterialsSequentially } from '../lib/materialOrder';
import { syncAllAppContentForOffline } from '../lib/offlineSync';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { MATERIAL_TYPE_LABELS, Material, MaterialType } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const DOC_TYPES: MaterialType[] = [
  'pdf_note',
  'textbook',
  'worksheet',
  'question_paper',
  'revision_note',
  'assignment',
  'model_paper',
  'answer_key',
];

export function PdfLibraryView() {
  const {
    user,
    language,
    selectedCurriculum,
    setSelectedCurriculum,
    selectedClass,
    setSelectedClass,
    selectedSubjectId,
    setSelectedSubjectId,
    selectedChapterId,
    setSelectedChapterId,
    subjects,
    chapters,
    materials,
    studentProgress,
    activePdfMaterial,
    setActivePdfMaterial,
  } = useApp();

  const [typeFilter, setTypeFilter] = useState<'all' | MaterialType>('all');
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.2);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfSearchQuery, setPdfSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [savingOffline, setSavingOffline] = useState(false);
  const [offlineSavedNote, setOfflineSavedNote] = useState<string | null>(null);
  const isOnline = useOnlineStatus();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);

  const publishedDocs = useMemo(
    () =>
      sortMaterialsSequentially(
        materials.filter((m) => m.status === 'published' && m.materialType !== 'video'),
        chapters
      ),
    [materials, chapters]
  );

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.curriculumId === selectedCurriculum && s.classNumber === selectedClass),
    [subjects, selectedCurriculum, selectedClass]
  );

  const subjectChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === selectedSubjectId),
    [chapters, selectedSubjectId]
  );

  const filteredDocs = useMemo(() => {
    return publishedDocs.filter((m) => {
      if (m.curriculumId !== selectedCurriculum) return false;
      if (m.classNumber !== selectedClass) return false;
      if (selectedSubjectId && m.subjectId !== selectedSubjectId) return false;
      if (selectedChapterId && m.chapterId !== selectedChapterId) return false;
      if (typeFilter !== 'all' && m.materialType !== typeFilter) return false;
      return true;
    });
  }, [publishedDocs, selectedCurriculum, selectedClass, selectedSubjectId, selectedChapterId, typeFilter]);

  const activeDoc: Material | null = useMemo(() => {
    if (activePdfMaterial && publishedDocs.some((d) => d.id === activePdfMaterial.id)) {
      return activePdfMaterial;
    }
    return filteredDocs[0] || publishedDocs[0] || null;
  }, [activePdfMaterial, filteredDocs, publishedDocs]);

  const docQueue = filteredDocs.length > 0 ? filteredDocs : publishedDocs;
  const activeDocIdx = activeDoc ? docQueue.findIndex((d) => d.id === activeDoc.id) : -1;
  const prevDoc = activeDocIdx > 0 ? docQueue[activeDocIdx - 1] : null;
  const nextDoc = activeDocIdx >= 0 && activeDocIdx < docQueue.length - 1 ? docQueue[activeDocIdx + 1] : null;

  const progressMap = useMemo(
    () => new Map(studentProgress.map((p) => [p.materialId, p])),
    [studentProgress]
  );

  const activeProgress = activeDoc ? progressMap.get(activeDoc.id) : undefined;
  const {
    url: resolvedDocUrl,
    loading: loadingCloudFile,
    error: cloudFileError,
  } = useCloudFileUrl(activeDoc?.fileUrl);

  const isPdfFile = useMemo(() => {
    if (!activeDoc) return false;
    return (
      activeDoc.mimeType === 'application/pdf' ||
      activeDoc.fileUrl.toLowerCase().endsWith('.pdf') ||
      (activeDoc.fileName || '').toLowerCase().endsWith('.pdf')
    );
  }, [activeDoc]);

  useEffect(() => {
    let cancelled = false;
    setPdfDoc(null);
    setNumPages(0);
    setPdfError(null);
    setSearchMatches([]);

    if (!activeDoc || !isPdfFile || !resolvedDocUrl) return;

    const load = async () => {
      setLoadingPdf(true);
      try {
        const task = pdfjsLib.getDocument({ url: resolvedDocUrl });
        const docProxy = await task.promise;
        if (cancelled) return;
        setPdfDoc(docProxy);
        setNumPages(docProxy.numPages);
        const savedPage = activeProgress?.lastPage;
        const startPage = savedPage && savedPage >= 1 && savedPage <= docProxy.numPages ? savedPage : 1;
        setCurrentPage(startPage);
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : 'Unable to load PDF preview.');
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id, resolvedDocUrl, isPdfFile]);

  useEffect(() => {
    let renderTask: pdfjsLib.RenderTask | null = null;
    if (!pdfDoc || !canvasRef.current || currentPage < 1 || currentPage > numPages) return;

    const renderPage = async () => {
      const page = await pdfDoc.getPage(currentPage);
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.height = viewport.height;
      canvas.width = viewport.width;

      renderTask = page.render({ canvasContext: ctx, viewport, canvas });
      await renderTask.promise;

      if (user && activeDoc) {
        void upsertStudentProgress(user.uid, activeDoc, {
          lastPage: currentPage,
          totalPages: numPages,
        });
      }
    };

    void renderPage();
    return () => {
      if (renderTask) renderTask.cancel();
    };
  }, [pdfDoc, currentPage, scale, numPages]);

  const handleSearchPdfText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfDoc || !pdfSearchQuery.trim()) {
      setSearchMatches([]);
      return;
    }
    const q = pdfSearchQuery.trim().toLowerCase();
    const matches: number[] = [];
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .toLowerCase();
      if (text.includes(q)) matches.push(i);
    }
    setSearchMatches(matches);
    if (matches.length > 0) setCurrentPage(matches[0]);
  };

  const handleFullscreen = () => {
    if (!viewerRef.current) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void viewerRef.current.requestFullscreen();
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
      {/* Curriculum & Type Filters */}
      <div className="glass-card rounded-2xl p-3.5 sm:p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Curriculum</label>
            <select
              value={selectedCurriculum}
              onChange={(e) => setSelectedCurriculum(e.target.value as 'kerala_scert' | 'cbse_ncert')}
              className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
            >
              <option value="kerala_scert">Kerala State (SCERT)</option>
              <option value="cbse_ncert">CBSE (NCERT)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Class</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(Number(e.target.value))}
              className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
                <option key={c} value={c}>Class {c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Subject</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
            >
              <option value="">{classSubjects.length === 0 ? 'No subjects added yet' : 'All Subjects'}</option>
              {classSubjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Chapter</label>
            <select
              value={selectedChapterId}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
            >
              <option value="">{subjectChapters.length === 0 ? 'No chapters added yet' : 'All Chapters'}</option>
              {subjectChapters.map((c) => (
                <option key={c.id} value={c.id}>Ch {c.chapterNumber}: {c.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Material Category Segmented Filter */}
        <div className="flex items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`px-3 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              typeFilter === 'all'
                ? 'btn-gradient-primary'
                : 'bg-slate-100 dark:bg-[#101526] text-slate-700 dark:text-[#A0A8BC] hover:text-[#F5F7FF]'
            }`}
          >
            All Library
          </button>
          {DOC_TYPES.map((typeKey) => (
            <button
              key={typeKey}
              type="button"
              onClick={() => setTypeFilter(typeKey)}
              className={`px-3 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === typeKey
                  ? 'btn-gradient-primary'
                  : 'bg-slate-100 dark:bg-[#101526] text-slate-700 dark:text-[#A0A8BC] hover:text-[#F5F7FF]'
              }`}
            >
              {MATERIAL_TYPE_LABELS[typeKey][language]}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Document Shelf & Built-In PDF Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 glass-card rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/15 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                Study Library
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-[#45C8FF] tabular-nums">
                {filteredDocs.length} files
              </span>
            </div>
            {isOnline && publishedDocs.length > 0 && (
              <button
                type="button"
                disabled={savingOffline}
                onClick={async () => {
                  setSavingOffline(true);
                  setOfflineSavedNote(null);
                  try {
                    const res = await syncAllAppContentForOffline({
                      materials: publishedDocs,
                      tests: [],
                      includeVideos: false,
                    });
                    setOfflineSavedNote(
                      language === 'ml'
                        ? `${res.cachedFiles} ഫയലുകൾ ഓഫ്‌ലൈനിലേക്ക് സേവ് ചെയ്തു`
                        : `${res.cachedFiles} files ready offline`
                    );
                  } finally {
                    setSavingOffline(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-[#45C8FF] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {savingOffline
                    ? language === 'ml'
                      ? 'സേവ് ചെയ്യുന്നു...'
                      : 'Saving...'
                    : language === 'ml'
                    ? 'ഓഫ്‌ലൈൻ സേവ്'
                    : 'Save Offline'}
                </span>
              </button>
            )}
          </div>
          {offlineSavedNote && (
            <div className="px-4 py-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border-b border-emerald-200 dark:border-emerald-500/20">
              {offlineSavedNote}
            </div>
          )}
          {filteredDocs.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
              No published documents match this filter yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15 max-h-[280px] lg:max-h-[640px] overflow-y-auto">
              {filteredDocs.map((item, idx) => {
                const selected = activeDoc?.id === item.id;
                const prog = progressMap.get(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePdfMaterial(item)}
                    className={`w-full text-left p-3.5 min-h-[44px] flex items-start gap-3 transition-colors cursor-pointer ${
                      selected ? 'bg-sky-50 dark:bg-[#4F8CFF]/20' : 'hover:bg-slate-50 dark:hover:bg-[#171D30]/70'
                    }`}
                  >
                    <FileText className="w-4 h-4 text-sky-700 dark:text-[#45C8FF] mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] line-clamp-2">
                        {idx + 1}. {item.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-1 tabular-nums">
                        {MATERIAL_TYPE_LABELS[item.materialType][language]} · Class {item.classNumber}
                        {prog?.lastPage ? ` · Page ${prog.lastPage}` : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Built-In Document / PDF Viewer */}
        <div
          ref={viewerRef}
          className="lg:col-span-8 glass-card rounded-2xl overflow-hidden flex flex-col"
        >
          {!activeDoc ? (
            <div className="p-12 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
              Select a PDF note, textbook, worksheet, or question paper from the library to open it inside the reader.
            </div>
          ) : (
            <>
              {/* Reader Toolbar */}
              <div className="px-3 sm:px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#070912]/70">
                <div className="min-w-0 w-full sm:w-auto">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate sm:max-w-md">
                    {activeDoc.title}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-[#45C8FF]">
                    {MATERIAL_TYPE_LABELS[activeDoc.materialType][language]} · Class {activeDoc.classNumber}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {isPdfFile && numPages > 0 && (
                    <>
                      <div className="flex items-center gap-1 border border-slate-200 dark:border-[#4F8CFF]/25 rounded-lg px-1.5 min-h-[40px] bg-white dark:bg-[#171D30]">
                        <button
                          type="button"
                          disabled={currentPage <= 1}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          aria-label="Previous page"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono-tabular text-xs px-1">
                          {currentPage} / {numPages}
                        </span>
                        <button
                          type="button"
                          disabled={currentPage >= numPages}
                          onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          aria-label="Next page"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1 border border-slate-200 dark:border-[#4F8CFF]/25 rounded-lg px-1.5 min-h-[40px] bg-white dark:bg-[#171D30]">
                        <button
                          type="button"
                          onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(1))))}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                          aria-label="Zoom out"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono-tabular text-xs px-1">{Math.round(scale * 100)}%</span>
                        <button
                          type="button"
                          onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.2).toFixed(1))))}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                          aria-label="Zoom in"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <form onSubmit={(e) => void handleSearchPdfText(e)} className="flex items-center gap-1 flex-1 sm:flex-none min-w-[160px]">
                        <input
                          type="text"
                          value={pdfSearchQuery}
                          onChange={(e) => setPdfSearchQuery(e.target.value)}
                          placeholder="Find in PDF..."
                          className="flex-1 sm:w-36 min-h-[40px] px-2.5 text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#171D30] text-slate-900 dark:text-[#F5F7FF]"
                        />
                        <button
                          type="submit"
                          aria-label="Search PDF"
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#171D30] cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </>
                  )}

                  {user && (
                    <button
                      type="button"
                      onClick={() =>
                        void upsertStudentProgress(user.uid, activeDoc, {
                          saved: !(activeProgress?.saved ?? false),
                        })
                      }
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border text-xs cursor-pointer ${
                        activeProgress?.saved
                          ? 'border-[#45C8FF] text-sky-700 dark:text-[#45C8FF] bg-sky-50 dark:bg-[#4F8CFF]/20'
                          : 'border-slate-200 dark:border-[#4F8CFF]/25 text-slate-600 dark:text-[#A0A8BC]'
                      }`}
                      aria-label="Save material"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleFullscreen}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#171D30] cursor-pointer"
                    aria-label="Fullscreen reader"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>

                  {docQueue.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!prevDoc}
                        onClick={() => prevDoc && setActivePdfMaterial(prevDoc)}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[40px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#171D30] text-slate-700 dark:text-[#F5F7FF] disabled:opacity-40 cursor-pointer"
                        title="Previous Document"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Prev File</span>
                      </button>
                      <button
                        type="button"
                        disabled={!nextDoc}
                        onClick={() => nextDoc && setActivePdfMaterial(nextDoc)}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[40px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#171D30] text-slate-700 dark:text-[#F5F7FF] disabled:opacity-40 cursor-pointer"
                        title="Next Document"
                      >
                        <span className="hidden sm:inline">Next File</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {activeDoc.allowDownload && resolvedDocUrl && (
                    <>
                      {isDriveUrl(resolvedDocUrl) && extractDriveViewUrl(resolvedDocUrl) && (
                        <a
                          href={extractDriveViewUrl(resolvedDocUrl) || resolvedDocUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-medium rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-[#45C8FF] hover:bg-sky-500/20"
                          title="Open in Google Drive / Save to My Drive"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Save to Drive</span>
                        </a>
                      )}
                      <a
                        href={
                          isDriveUrl(resolvedDocUrl)
                            ? extractDriveDownloadUrl(resolvedDocUrl) || resolvedDocUrl
                            : !isCloudFileUrl(activeDoc.fileUrl) && activeDoc.storageFileId
                            ? `${resolvedDocUrl}?download=1`
                            : resolvedDocUrl
                        }
                        download={activeDoc.fileName || `${activeDoc.title}.pdf`}
                        className="btn-3d btn-gradient-primary inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </a>
                    </>
                  )}
                </div>
              </div>

              {searchMatches.length > 0 && (
                <div className="px-3 sm:px-4 py-2 bg-sky-50 dark:bg-[#101526] border-b border-sky-200 dark:border-[#4F8CFF]/25 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-sky-800 dark:text-[#45C8FF] font-medium">
                    Matches on pages:
                  </span>
                  {searchMatches.slice(0, 12).map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => setCurrentPage(pg)}
                      className={`px-2.5 min-h-[32px] rounded font-mono-tabular cursor-pointer ${
                        currentPage === pg
                          ? 'btn-gradient-primary'
                          : 'bg-white dark:bg-[#171D30] text-slate-700 dark:text-[#F5F7FF] border border-slate-200 dark:border-[#4F8CFF]/25'
                      }`}
                    >
                      {pg}
                    </button>
                  ))}
                </div>
              )}

              {/* Reader Canvas Body */}
              <div className="p-2.5 sm:p-4 bg-slate-100 dark:bg-[#070912] min-h-[380px] sm:min-h-[540px] max-h-[75vh] overflow-auto flex justify-center items-start">
                {loadingCloudFile ? (
                  <div className="py-20 text-sm text-[#45C8FF]">Loading document from permanent cloud storage...</div>
                ) : cloudFileError ? (
                  <div className="py-20 text-sm text-rose-500 text-center">{cloudFileError}</div>
                ) : !isOnline && isDriveUrl(resolvedDocUrl) ? (
                  <div className="py-16 px-4 text-center space-y-2 max-w-md">
                    <p className="text-sm font-semibold text-slate-800 dark:text-[#F5F7FF]">
                      {language === 'ml'
                        ? 'ഈ Google Drive ഫയൽ ഓൺലൈനിൽ മാത്രമേ തുറക്കാനാകൂ'
                        : 'This external Google Drive link requires internet access'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                      {language === 'ml'
                        ? 'അപ്‌ലോഡ് ചെയ്ത PDF-കളും സേവ് ചെയ്ത ഫയലുകളും ഓഫ്‌ലൈൻ മോഡിൽ ലഭ്യമാണ്.'
                        : 'Uploaded PDFs and cached library documents remain readable in Offline Mode.'}
                    </p>
                  </div>
                ) : isPdfFile ? (
                  loadingPdf ? (
                    <div className="py-20 text-sm text-[#A0A8BC]">Loading PDF document...</div>
                  ) : pdfError ? (
                    <div className="w-full space-y-3 text-center py-8">
                      <p className="text-sm text-rose-500">{pdfError}</p>
                      <iframe
                        src={resolvedDocUrl}
                        title={activeDoc.title}
                        className="w-full h-[460px] sm:h-[520px] border border-[#4F8CFF]/25 rounded-lg bg-white"
                      />
                    </div>
                  ) : (
                    <canvas
                      ref={canvasRef}
                      className="shadow-md rounded bg-white max-w-full h-auto"
                    />
                  )
                ) : activeDoc.mimeType?.startsWith('image/') ? (
                  <img
                    src={resolvedDocUrl}
                    alt={activeDoc.title}
                    referrerPolicy="no-referrer"
                    className="max-w-full h-auto rounded-lg border border-[#4F8CFF]/25"
                  />
                ) : (
                  <iframe
                    src={resolvedDocUrl}
                    title={activeDoc.title}
                    className="w-full h-[460px] sm:h-[540px] rounded-lg border border-[#4F8CFF]/25 bg-white"
                  />
                )}
              </div>

              {(prevDoc || nextDoc) && (
                <div className="px-4 py-3 border-t border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/70 dark:bg-[#070912]/70 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={!prevDoc}
                    onClick={() => prevDoc && setActivePdfMaterial(prevDoc)}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] text-slate-700 dark:text-[#F5F7FF] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span className="truncate max-w-[160px] sm:max-w-[240px]">
                      {prevDoc ? `Previous: ${prevDoc.title}` : 'Start of list'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!nextDoc}
                    onClick={() => nextDoc && setActivePdfMaterial(nextDoc)}
                    className="btn-3d btn-gradient-primary inline-flex items-center gap-1.5 px-4 min-h-[38px] text-xs rounded-lg disabled:opacity-40 cursor-pointer"
                  >
                    <span className="truncate max-w-[160px] sm:max-w-[240px]">
                      {nextDoc ? `Next: ${nextDoc.title}` : 'End of list'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
