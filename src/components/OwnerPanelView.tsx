import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Database,
  Edit3,
  Eye,
  FilePlus,
  FileText,
  FolderUp,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Link2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
  HardDrive,
  AlertOctagon,
  Archive,
  ArrowUpDown,
  Check,
  CheckSquare,
  EyeOff,
  FolderSync,
  GripVertical,
  ListPlus,
  MoveRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  archiveChapterRecord,
  bulkSaveChapters,
  cleanupPlaceholderChapters,
  deleteChapterRecord,
  deleteChapterWithAttachedContent,
  deleteMaterialRecord,
  deleteMaterialsBulk,
  deleteSubjectRecord,
  deleteTestRecord,
  getPendingSyncQueue,
  isItemPendingSync,
  makeSafeId,
  moveChapterContent,
  renumberChaptersSequentially,
  reorderChapters,
  reorderSubjects,
  saveAcademicYearRecord,
  saveChapterRecord,
  saveMaterial,
  saveSiteSettingsRecord,
  saveSubjectRecord,
  saveTestWithQuestions,
  syncPendingQueueToFirestore,
  toggleMaterialPublish,
  toggleTestPublish,
  updateCurriculumEdition,
} from '../lib/firestoreService';
import {
  Chapter,
  CurriculumId,
  MATERIAL_TYPE_LABELS,
  Material,
  MaterialType,
  PublishStatus,
  QuestionType,
  SourceType,
  Subject,
  TEST_CATEGORY_LABELS,
  Test,
  TestCategory,
  TestQuestion,
} from '../types';
import { SUBJECT_ICON_OPTIONS, SubjectIcon } from './SubjectIcon';
import {
  MAX_DIRECT_CLOUD_UPLOAD_BYTES,
  deleteCloudFileRecord,
  extractCloudFileId,
  subscribeCloudFilesStats,
  uploadFileToFirestoreCloud,
} from '../lib/cloudFileStorage';
import { CloudMediaImg } from './CloudMediaImg';
import {
  DriveUploadProgress,
  extractDriveEmbedUrl,
  hasDriveAuthorization,
  isDriveUrl,
  makeDriveFilePublic,
  makeMultipleDriveFilesPublic,
  requestDriveAuthorization,
  uploadLargeVideoToGoogleDrive,
} from '../lib/googleDriveService';
import { isQuotaExhausted } from '../lib/firebase';

type OwnerTab =
  | 'overview'
  | 'curriculum'
  | 'classes'
  | 'subjects'
  | 'chapters'
  | 'videos'
  | 'pdfs'
  | 'tests';

interface PendingUploadItem {
  localId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageFileId: string;
  fileUrl: string;
  thumbnailUrl: string;
  curriculumId: CurriculumId;
  classNumber: number;
  subjectId: string;
  chapterId: string;
  materialType: MaterialType;
  title: string;
  description: string;
  durationSeconds: number;
  allowDownload: boolean;
  aiDetected: boolean;
  aiConfidenceNote: string;
  mismatchWarning: string | null;
  sourceType?: SourceType;
}

const PDF_MATERIAL_TYPES: MaterialType[] = [
  'pdf_note',
  'textbook',
  'worksheet',
  'question_paper',
  'revision_note',
  'assignment',
  'model_paper',
  'answer_key',
];

const inputClass =
  'w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A0A8BC]/60 focus:outline-2 focus:outline-[#45C8FF]';

const textareaClass =
  'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A0A8BC]/60 focus:outline-2 focus:outline-[#45C8FF]';

export function OwnerPanelView() {
  const {
    user,
    isOwner,
    signInWithGoogle,
    siteSettings,
    curricula,
    classes,
    subjects,
    chapters,
    academicYears,
    materials,
    tests,
    uploadHistory,
    aiStatus,
    refreshAiStatus,
    syncSeedToCloud,
    activeVideoMaterial,
    setActiveVideoMaterial,
    activePdfMaterial,
    setActivePdfMaterial,
    setRoute,
  } = useApp();

  const [tab, setTab] = useState<OwnerTab>('overview');
  const [storageStats, setStorageStats] = useState<{ totalFiles: number; totalBytes: number }>({
    totalFiles: 0,
    totalBytes: 0,
  });
  const [verifyingAi, setVerifyingAi] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Site Branding & Custom AI Settings state
  const [brandName, setBrandName] = useState(siteSettings.siteName || 'Smart Study Hub');
  const [brandTagline, setBrandTagline] = useState(siteSettings.tagline || '');
  const [brandLogoUrl, setBrandLogoUrl] = useState(siteSettings.logoUrl || '');
  const [customAiUrl, setCustomAiUrl] = useState(siteSettings.customAiUrl || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBrand, setSavingBrand] = useState(false);

  // Edition & Academic Year form
  const [scertEdition, setScertEdition] = useState('');
  const [cbseEdition, setCbseEdition] = useState('');
  const [newYearBoard, setNewYearBoard] = useState<CurriculumId>('kerala_scert');
  const [newYearLabel, setNewYearLabel] = useState('');
  const [newYearEdition, setNewYearEdition] = useState('');

  // Subjects Manager state
  const [currBoard, setCurrBoard] = useState<CurriculumId>('kerala_scert');
  const [currClass, setCurrClass] = useState<number>(8);
  const [currSubjectId, setCurrSubjectId] = useState<string>('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectNameMl, setNewSubjectNameMl] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newSubjectMedium, setNewSubjectMedium] = useState('English');
  const [newSubjectIcon, setNewSubjectIcon] = useState('BookOpen');
  const [newSubjectImageUrl, setNewSubjectImageUrl] = useState('');
  const [uploadingSubImg, setUploadingSubImg] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [confirmDeleteSubId, setConfirmDeleteSubId] = useState<string | null>(null);

  // Chapters Manager state
  const [newChapterNum, setNewChapterNum] = useState<number>(1);
  const [newChapterName, setNewChapterName] = useState('');
  const [newChapterNameMl, setNewChapterNameMl] = useState('');
  const [newChapterEdition, setNewChapterEdition] = useState('');
  const [newChapterSummary, setNewChapterSummary] = useState('');
  const [newChapterThumbUrl, setNewChapterThumbUrl] = useState('');
  const [uploadingChapImg, setUploadingChapImg] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);

  // New Upgrade: Modal, Bulk Add, Renumber, and Advanced Delete states
  const [isAddChapterModalOpen, setIsAddChapterModalOpen] = useState(false);
  const [isBulkAddModalOpen, setIsBulkAddModalOpen] = useState(false);
  const [bulkCount, setBulkCount] = useState<number>(10);
  const [bulkStartNum, setBulkStartNum] = useState<number>(1);
  const [bulkMode, setBulkMode] = useState<'generate' | 'paste'>('generate');
  const [bulkPastedText, setBulkPastedText] = useState('');
  const [bulkList, setBulkList] = useState<Array<{ chapterNumber: number; name: string; nameMl: string }>>([]);
  const [isSavingBulk, setIsSavingBulk] = useState(false);

  // Advanced Delete & Content Safety state
  const [chapterToDelete, setChapterToDelete] = useState<Chapter | null>(null);
  const [deleteResolution, setDeleteResolution] = useState<'move' | 'archive' | 'delete_all'>('move');
  const [targetMoveChapterId, setTargetMoveChapterId] = useState<string>('');
  const [renumberAfterDelete, setRenumberAfterDelete] = useState<boolean>(true);
  const [deleteTypedConfirmation, setDeleteTypedConfirmation] = useState('');
  const [isDeletingChapter, setIsDeletingChapter] = useState(false);

  // Renumber All Sequentially Modal
  const [renumberModalOpen, setRenumberModalOpen] = useState(false);
  const [isRenumbering, setIsRenumbering] = useState(false);

  // Drag and Drop & Search
  const [draggedChapterIndex, setDraggedChapterIndex] = useState<number | null>(null);
  const [dragOverChapterIndex, setDragOverChapterIndex] = useState<number | null>(null);
  const [chapterSearchQuery, setChapterSearchQuery] = useState('');

  // Shared Upload / Video / PDF Target Selectors
  const [uploadMode, setUploadMode] = useState<'file' | 'link'>('file');
  const [targetCurriculum, setTargetCurriculum] = useState<CurriculumId>('kerala_scert');
  const [targetYear, setTargetYear] = useState('2025-26');
  const [targetClass, setTargetClass] = useState<number>(8);
  const [targetSubjectId, setTargetSubjectId] = useState<string>('');
  const [targetChapterId, setTargetChapterId] = useState<string>('');
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [driveProgress, setDriveProgress] = useState<DriveUploadProgress | null>(null);
  const [authorizingDrive, setAuthorizingDrive] = useState(false);
  const [driveConnected, setDriveConnected] = useState<boolean>(() => hasDriveAuthorization());
  const [sharingDriveFiles, setSharingDriveFiles] = useState(false);
  const [driveShareStatus, setDriveShareStatus] = useState<string | null>(null);
  const [pendingItems, setPendingItems] = useState<PendingUploadItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getPendingSyncQueue().length);
  const [syncingCloud, setSyncingCloud] = useState(false);

  useEffect(() => {
    setDriveConnected(hasDriveAuthorization());
    const updatePending = () => {
      setPendingSyncCount(getPendingSyncQueue().length);
    };
    updatePending();
    window.addEventListener('eirvano_local_data_changed', updatePending);
    // Attempt automatic sync on load
    void syncPendingQueueToFirestore().then((res) => {
      if (res.syncedCount > 0) {
        setSyncMessage(`Auto-synced ${res.syncedCount} pending item(s) to Firebase Cloud!`);
      }
    });
    return () => window.removeEventListener('eirvano_local_data_changed', updatePending);
  }, []);

  const handleTriggerCloudSync = async () => {
    setSyncingCloud(true);
    try {
      const res = await syncPendingQueueToFirestore();
      if (res.message) {
        setSyncMessage(res.message);
      } else if (res.syncedCount > 0) {
        setSyncMessage(`Successfully synced ${res.syncedCount} item(s) to Firebase Cloud!`);
      } else {
        setSyncMessage('All items are synced with Firebase Cloud.');
      }
      setPendingSyncCount(res.remainingCount);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleConnectGoogleDrive = async () => {
    setAuthorizingDrive(true);
    setActionError(null);
    setUploadError(null);
    try {
      await requestDriveAuthorization();
      setDriveConnected(true);
      setSyncMessage('Google Drive connected! Uploads and pasted Drive links will automatically be shared publicly for all students.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Google Drive authorization failed');
    } finally {
      setAuthorizingDrive(false);
    }
  };

  const driveMaterialsList = useMemo(
    () => materials.filter((m) => m.sourceType === 'google_drive' || isDriveUrl(m.fileUrl)),
    [materials]
  );

  const handleAutoShareAllDriveFiles = async () => {
    if (driveMaterialsList.length === 0) return;
    setSharingDriveFiles(true);
    setDriveShareStatus(null);
    setUploadError(null);
    try {
      const res = await makeMultipleDriveFilesPublic(driveMaterialsList, (done, total) => {
        setDriveShareStatus(`Sharing Drive files (${done}/${total})...`);
      });
      setDriveConnected(hasDriveAuthorization());
      if (res.failedCount === 0) {
        setSyncMessage(
          `✓ All ${res.updatedCount} Google Drive file(s) are now Public ("Anyone with the link")! Students can open them immediately without requesting access.`
        );
        setDriveShareStatus(`✓ Auto-shared ${res.updatedCount}/${res.updatedCount} Drive files publicly.`);
      } else {
        setSyncMessage(
          `Updated ${res.updatedCount} Drive file(s). ${res.failedCount} could not be updated (check ownership in Google Drive).`
        );
        setDriveShareStatus(`Updated ${res.updatedCount}, skipped ${res.failedCount}.`);
        if (res.errors.length > 0) {
          setUploadError(res.errors[0]);
        }
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not update Google Drive permissions.');
    } finally {
      setSharingDriveFiles(false);
    }
  };

  // External Link / YouTube form (Single & Bulk)
  const [linkEntryMode, setLinkEntryMode] = useState<'single' | 'bulk'>('single');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkType, setLinkType] = useState<MaterialType>('video');
  const [linkDescription, setLinkDescription] = useState('');
  const [linkThumbUrl, setLinkThumbUrl] = useState('');
  const [linkDurationMin, setLinkDurationMin] = useState(15);
  const [linkAllowDownload, setLinkAllowDownload] = useState(true);
  const [bulkLinksText, setBulkLinksText] = useState('');
  const [bulkLinkTitlePrefix, setBulkLinkTitlePrefix] = useState('');
  const [bulkLinkStartNum, setBulkLinkStartNum] = useState(1);
  const [bulkLinkPreview, setBulkLinkPreview] = useState<
    Array<{ id: string; title: string; url: string; durationMin: number; materialType: MaterialType }>
  >([]);
  const [bulkChapterAssignMode, setBulkChapterAssignMode] = useState<'sequential_chapters' | 'same_chapter'>(
    'sequential_chapters'
  );
  const [savingBulkLinks, setSavingBulkLinks] = useState(false);
  const [savingBulkPending, setSavingBulkPending] = useState(false);

  // Material Edit Modal / Filter & Delete state
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [replacingFile, setReplacingFile] = useState(false);
  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(null);
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeletingMaterials, setBulkDeletingMaterials] = useState(false);
  const [contentFilterStatus, setContentFilterStatus] = useState<'all' | PublishStatus>('all');
  const [contentFilterType, setContentFilterType] = useState<'all' | MaterialType>('all');
  const [contentSearch, setContentSearch] = useState('');

  // Test Builder state
  const [testTitle, setTestTitle] = useState('');
  const [testDesc, setTestDesc] = useState('');
  const [testCategory, setTestCategory] = useState<TestCategory>('chapter_test');
  const [testCurriculum, setTestCurriculum] = useState<CurriculumId>('kerala_scert');
  const [testClass, setTestClass] = useState<number>(8);
  const [testSubjectId, setTestSubjectId] = useState('');
  const [testChapterId, setTestChapterId] = useState('');
  const [testDurationMin, setTestDurationMin] = useState(20);
  const [testPassMarks, setTestPassMarks] = useState(4);
  const [testQuestionsDraft, setTestQuestionsDraft] = useState<
    Array<{
      id: string;
      questionType: QuestionType;
      prompt: string;
      optionsText: string;
      correctAnswer: string;
      explanation: string;
      marks: number;
    }>
  >([
    {
      id: makeSafeId('q'),
      questionType: 'mcq',
      prompt: '',
      optionsText: 'Option A, Option B, Option C, Option D',
      correctAnswer: 'Option A',
      explanation: '',
      marks: 1,
    },
  ]);
  const [savingTest, setSavingTest] = useState(false);

  // Sync brand & custom AI settings state when Firestore updates
  useEffect(() => {
    setBrandName(siteSettings.siteName || 'Smart Study Hub');
    setBrandTagline(siteSettings.tagline || '');
    setBrandLogoUrl(siteSettings.logoUrl || '');
    setCustomAiUrl(siteSettings.customAiUrl || '');
  }, [siteSettings]);

  // Sync curriculum editions
  useEffect(() => {
    const sc = curricula.find((c) => c.id === 'kerala_scert');
    const cb = curricula.find((c) => c.id === 'cbse_ncert');
    if (sc?.activeEdition) setScertEdition(sc.activeEdition);
    if (cb?.activeEdition) setCbseEdition(cb.activeEdition);
  }, [curricula]);

  useEffect(() => {
    if (!user || !isOwner) return;
    const unsub = subscribeCloudFilesStats((stats) => {
      setStorageStats(stats);
    });
    return () => unsub();
  }, [user, isOwner]);

  // Keep upload subject/chapter cleanly synced (including empty states!)
  const uploadSubjects = useMemo(
    () => subjects.filter((s) => s.curriculumId === targetCurriculum && s.classNumber === targetClass),
    [subjects, targetCurriculum, targetClass]
  );
  useEffect(() => {
    if (uploadSubjects.length > 0 && !uploadSubjects.some((s) => s.id === targetSubjectId)) {
      setTargetSubjectId(uploadSubjects[0].id);
    } else if (uploadSubjects.length === 0 && targetSubjectId !== '') {
      setTargetSubjectId('');
    }
  }, [uploadSubjects, targetSubjectId]);

  const uploadChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.subjectId === targetSubjectId)
        .sort((a, b) => (a.chapterNumber ?? a.order ?? 0) - (b.chapterNumber ?? b.order ?? 0)),
    [chapters, targetSubjectId]
  );
  useEffect(() => {
    if (uploadChapters.length > 0 && !uploadChapters.some((c) => c.id === targetChapterId)) {
      setTargetChapterId(uploadChapters[0].id);
    } else if (uploadChapters.length === 0 && targetChapterId !== '') {
      setTargetChapterId('');
    }
  }, [uploadChapters, targetChapterId]);

  const previewChapterTargetForIndex = (
    idx: number,
    subjectId: string,
    startChapterId: string,
    mode: 'sequential_chapters' | 'same_chapter'
  ): { chapterNumber: number; name: string; isNew: boolean; existing?: Chapter } => {
    const subChaps = chapters
      .filter((c) => c.subjectId === subjectId)
      .sort((a, b) => (a.chapterNumber ?? a.order ?? 0) - (b.chapterNumber ?? b.order ?? 0));
    if (mode === 'same_chapter') {
      const selected = subChaps.find((c) => c.id === startChapterId) || subChaps[0];
      if (selected) {
        return { chapterNumber: selected.chapterNumber, name: selected.name, isNew: false, existing: selected };
      }
      return { chapterNumber: 1, name: 'Chapter 1', isNew: true };
    }
    const startIdx = startChapterId ? Math.max(0, subChaps.findIndex((c) => c.id === startChapterId)) : 0;
    const targetIdx = startIdx + idx;
    if (targetIdx < subChaps.length) {
      const ch = subChaps[targetIdx];
      return { chapterNumber: ch.chapterNumber, name: ch.name, isNew: false, existing: ch };
    }
    const maxNum = subChaps.reduce((m, c) => Math.max(m, c.chapterNumber || 0), 0);
    const overflow = targetIdx - subChaps.length + 1;
    const chapNum = Math.min(100, maxNum + overflow);
    return { chapterNumber: chapNum, name: `Chapter ${chapNum}`, isNew: true };
  };

  const ensureChapterForIndex = async (
    idx: number,
    subjectId: string,
    curriculumId: CurriculumId,
    classNumber: number,
    startChapterId: string,
    mode: 'sequential_chapters' | 'same_chapter',
    createdCache: Map<number, Chapter>
  ): Promise<Chapter> => {
    const plan = previewChapterTargetForIndex(idx, subjectId, startChapterId, mode);
    if (plan.existing) return plan.existing;
    const cached = createdCache.get(plan.chapterNumber);
    if (cached) return cached;

    const existingSubChaps = chapters.filter((c) => c.subjectId === subjectId);
    const currentMaxOrder = existingSubChaps.reduce((m, c) => Math.max(m, c.order || 0), 0);
    const newChapter: Chapter = {
      id: makeSafeId(`${subjectId}_ch${plan.chapterNumber}`),
      curriculumId,
      academicYear: targetYear || '2025-26',
      classNumber,
      subjectId,
      chapterNumber: plan.chapterNumber,
      name: plan.name,
      order: Math.min(200, currentMaxOrder + createdCache.size + 1),
      verificationStatus: 'verified',
      isPublic: true,
    };
    await saveChapterRecord(newChapter, true);
    createdCache.set(plan.chapterNumber, newChapter);
    return newChapter;
  };

  // Keep Subject/Chapter manager board+class synced cleanly
  const currSubjects = useMemo(
    () => subjects.filter((s) => s.curriculumId === currBoard && s.classNumber === currClass),
    [subjects, currBoard, currClass]
  );
  useEffect(() => {
    if (currSubjects.length > 0 && !currSubjects.some((s) => s.id === currSubjectId)) {
      setCurrSubjectId(currSubjects[0].id);
    } else if (currSubjects.length === 0 && currSubjectId !== '') {
      setCurrSubjectId('');
    }
  }, [currSubjects, currSubjectId]);

  const currChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.subjectId === currSubjectId)
        .sort((a, b) => (a.chapterNumber ?? a.order ?? 0) - (b.chapterNumber ?? b.order ?? 0)),
    [chapters, currSubjectId]
  );

  const nextCalculatedChapterNum = useMemo(() => {
    if (currChapters.length === 0) return 1;
    const maxNum = currChapters.reduce((max, c) => Math.max(max, c.chapterNumber || 0), 0);
    return maxNum + 1;
  }, [currChapters]);

  useEffect(() => {
    setNewChapterNum(nextCalculatedChapterNum);
    setBulkStartNum(nextCalculatedChapterNum);
  }, [nextCalculatedChapterNum, currSubjectId]);

  // Synchronize bulkList whenever bulkMode, bulkCount, bulkStartNum, or bulkPastedText changes
  useEffect(() => {
    if (bulkMode === 'generate') {
      const generated: Array<{ chapterNumber: number; name: string; nameMl: string }> = [];
      const count = Math.max(1, Math.min(50, bulkCount || 1));
      const start = Math.max(1, bulkStartNum || 1);
      for (let i = 0; i < count; i += 1) {
        const num = start + i;
        generated.push({
          chapterNumber: num,
          name: `Chapter ${num}`,
          nameMl: '',
        });
      }
      setBulkList(generated);
    } else {
      const lines = bulkPastedText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) {
        setBulkList([]);
        return;
      }
      const parsed: Array<{ chapterNumber: number; name: string; nameMl: string }> = [];
      const baseStart = Math.max(1, bulkStartNum || 1);
      lines.forEach((line, idx) => {
        let chapNum = baseStart + idx;
        let title = line;
        const match = line.match(/^(?:chapter\s*|ch\s*|\b)?(\d+)[\s.:\-–—]+(.*)$/i);
        if (match && match[1] && match[2]) {
          chapNum = parseInt(match[1], 10);
          title = match[2].trim();
        }
        parsed.push({
          chapterNumber: chapNum,
          name: title || `Chapter ${chapNum}`,
          nameMl: '',
        });
      });
      setBulkList(parsed);
    }
  }, [bulkMode, bulkCount, bulkStartNum, bulkPastedText]);

  // Parse pasted bulk URLs (supports "Title | URL" or plain URL per line)
  useEffect(() => {
    const rawLines = bulkLinksText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.length === 0) {
      setBulkLinkPreview([]);
      return;
    }
    const isVideoTab = tab === 'videos';
    const defaultPrefix = bulkLinkTitlePrefix.trim() || (isVideoTab ? 'Lesson' : 'Document');
    const defaultType: MaterialType = isVideoTab
      ? 'video'
      : linkType === 'video'
      ? 'pdf_note'
      : linkType;
    const baseNum = Math.max(1, bulkLinkStartNum || 1);

    const parsed: Array<{
      id: string;
      title: string;
      url: string;
      durationMin: number;
      materialType: MaterialType;
    }> = [];

    rawLines.forEach((line, idx) => {
      let title = '';
      let url = '';
      if (line.includes('|')) {
        const pipeIdx = line.indexOf('|');
        const left = line.slice(0, pipeIdx).trim();
        const right = line.slice(pipeIdx + 1).trim();
        if (/^https?:\/\//i.test(left) && !/^https?:\/\//i.test(right)) {
          url = left;
          title = right;
        } else {
          title = left;
          url = right;
        }
      } else {
        const urlMatch = line.match(/(https?:\/\/\S+)/i);
        if (urlMatch) {
          url = urlMatch[1].trim();
          const beforeUrl = line.slice(0, urlMatch.index).replace(/[\s\-–—:,]+$/, '').trim();
          title = beforeUrl;
        }
      }

      if (!/^https?:\/\//i.test(url)) return;
      if (!title) {
        title = `${defaultPrefix} ${baseNum + parsed.length}`;
      }
      parsed.push({
        id: `bl_${idx}_${parsed.length}`,
        title: title.slice(0, 195),
        url: url.slice(0, 995),
        durationMin: Math.max(1, linkDurationMin || 15),
        materialType: defaultType,
      });
    });
    setBulkLinkPreview(parsed);
  }, [bulkLinksText, bulkLinkTitlePrefix, bulkLinkStartNum, linkDurationMin, linkType, tab]);

  // Keep Test Builder subject/chapter synced cleanly
  const testSubjects = useMemo(
    () => subjects.filter((s) => s.curriculumId === testCurriculum && s.classNumber === testClass),
    [subjects, testCurriculum, testClass]
  );
  useEffect(() => {
    if (testSubjects.length > 0 && !testSubjects.some((s) => s.id === testSubjectId)) {
      setTestSubjectId(testSubjects[0].id);
    } else if (testSubjects.length === 0 && testSubjectId !== '') {
      setTestSubjectId('');
    }
  }, [testSubjects, testSubjectId]);

  const testChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === testSubjectId),
    [chapters, testSubjectId]
  );
  useEffect(() => {
    if (testChapterId && !testChapters.some((c) => c.id === testChapterId)) {
      setTestChapterId('');
    }
  }, [testChapters, testChapterId]);

  if (!user || !isOwner) {
    return (
      <div className="max-w-2xl mx-auto px-3 sm:px-6 py-12 sm:py-16">
        <div className="glass-card rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-500 dark:text-[#E7C84B] mx-auto" />
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Owner-Only Admin Panel
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#A0A8BC]">
            {user
              ? 'Your signed-in account has Student permissions. Only the verified platform Owner can add subjects, manage chapters, upload files, or publish content.'
              : 'Sign in with the verified Owner Google account to access curriculum, subject, chapter, video, PDF, test, and branding controls.'}
          </p>
          {!user && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="btn-3d btn-gradient-primary px-5 min-h-[44px] text-sm rounded-xl cursor-pointer"
            >
              Sign In as Owner
            </button>
          )}
        </div>
      </div>
    );
  }

  // Helper: Upload single image file permanently to Cloud Firestore
  const uploadSingleFileToStorage = async (file: File): Promise<string | null> => {
    const uploaded = await uploadFileToFirestoreCloud(file, user.uid);
    return uploaded.fileUrl;
  };

  // Dashboard Metrics
  const videoCount = materials.filter((m) => m.materialType === 'video').length;
  const pdfCount = materials.filter((m) => m.mimeType === 'application/pdf' || m.materialType === 'pdf_note').length;
  const noteCount = materials.filter((m) => m.materialType === 'pdf_note' || m.materialType === 'revision_note').length;
  const textbookCount = materials.filter((m) => m.materialType === 'textbook').length;
  const qpCount = materials.filter((m) => m.materialType === 'question_paper' || m.materialType === 'model_paper').length;
  const draftCount = materials.filter((m) => m.status === 'draft').length;
  const publishedCount = materials.filter((m) => m.status === 'published').length;
  const driveStorageBytes = materials
    .filter((m) => m.sourceType === 'google_drive')
    .reduce((sum, m) => sum + (m.fileSizeBytes || 0), 0);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const chapterMap = new Map(chapters.map((c) => [c.id, c]));

  const handleVerifyAi = async () => {
    setVerifyingAi(true);
    try {
      const token = await user.getIdToken();
      await fetch('/api/ai/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      await refreshAiStatus();
    } finally {
      setVerifyingAi(false);
    }
  };

  const handleFileSelection = async (fileList: FileList | null, modeHint?: 'video' | 'pdf') => {
    if (!fileList || fileList.length === 0) return;
    setUploadingFiles(true);
    setUploadProgress(0);
    setUploadError(null);

    try {
      const selectedFiles = Array.from(fileList)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
        .slice(0, 20);
      const token = await user.getIdToken();

      const catalogSample = subjects
        .filter((s) => s.classNumber === targetClass)
        .map((s) => `${s.curriculumId} Class ${s.classNumber} ${s.name}`)
        .join(', ');

      const newPending: PendingUploadItem[] = [];
      for (let i = 0; i < selectedFiles.length; i += 1) {
        const file = selectedFiles[i];
        const isVideo =
          modeHint === 'video' ||
          file.type.startsWith('video/') ||
          /\.(mp4|mkv|mov|avi|webm|flv|m4v)$/i.test(file.name);

        let uploaded: {
          storageFileId: string;
          fileName: string;
          fileSizeBytes: number;
          mimeType: string;
          fileUrl: string;
          sourceType: SourceType;
        };

        if (file.size > MAX_DIRECT_CLOUD_UPLOAD_BYTES || isQuotaExhausted() || driveConnected) {
          // Upload directly to Google Drive & automatically share publicly with students
          const driveRes = await uploadLargeVideoToGoogleDrive({
            file,
            title: file.name.replace(/\.[^.]+$/, ''),
            onProgress: (p) => {
              setDriveProgress(p);
              const overall = Math.round(((i + p.percent / 100) / selectedFiles.length) * 100);
              setUploadProgress(overall);
            },
          });
          setDriveConnected(true);
          uploaded = {
            storageFileId: driveRes.fileId,
            fileName: driveRes.fileName,
            fileSizeBytes: driveRes.fileSizeBytes,
            mimeType: driveRes.mimeType,
            fileUrl: driveRes.fileUrl,
            sourceType: 'google_drive',
          };
        } else {
          const cloudUp = await uploadFileToFirestoreCloud(file, user.uid, (pct) => {
            const overall = Math.round(((i + pct / 100) / selectedFiles.length) * 100);
            setUploadProgress(overall);
          });
          uploaded = {
            storageFileId: cloudUp.storageFileId,
            fileName: cloudUp.fileName,
            fileSizeBytes: cloudUp.fileSizeBytes,
            mimeType: cloudUp.mimeType,
            fileUrl: cloudUp.fileUrl,
            sourceType: 'upload',
          };
        }

        let analyzeJson: {
          detected?: {
            curriculumId?: CurriculumId | null;
            classNumber?: number | null;
            subjectName?: string | null;
            chapterNumber?: number | null;
            chapterName?: string | null;
            materialType?: MaterialType;
            title?: string;
            description?: string;
            confidenceNote?: string;
          };
          aiUsed?: boolean;
          note?: string;
        } = {};

        try {
          const analyzeRes = await fetch('/api/ai/analyze-upload', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              fileName: uploaded.fileName,
              mimeType: uploaded.mimeType,
              catalogSummary: catalogSample,
            }),
          });
          if (analyzeRes.ok) {
            analyzeJson = (await analyzeRes.json()) as typeof analyzeJson;
          }
        } catch {
          // Proceed with filename defaults if analysis request is unavailable
        }

        const det = analyzeJson.detected || {};
        const detCurriculum: CurriculumId =
          det.curriculumId === 'kerala_scert' || det.curriculumId === 'cbse_ncert'
            ? det.curriculumId
            : targetCurriculum;
        const detClass =
          typeof det.classNumber === 'number' && det.classNumber >= 1 && det.classNumber <= 10
            ? det.classNumber
            : targetClass;

        const matchingSub =
          subjects.find(
            (s) =>
              s.curriculumId === detCurriculum &&
              s.classNumber === detClass &&
              det.subjectName &&
              s.name.toLowerCase().includes(det.subjectName.toLowerCase())
          ) ||
          subjects.find((s) => s.id === targetSubjectId) ||
          subjects.find((s) => s.curriculumId === detCurriculum && s.classNumber === detClass);

        const matchingChap =
          chapters.find(
            (c) =>
              c.subjectId === (matchingSub?.id || '') &&
              ((det.chapterNumber && c.chapterNumber === det.chapterNumber) ||
                (det.chapterName && c.name.toLowerCase().includes(det.chapterName.toLowerCase())))
          ) ||
          chapters.find((c) => c.id === targetChapterId) ||
          chapters.find((c) => c.subjectId === (matchingSub?.id || ''));

        const isSequentialBulk = selectedFiles.length > 1 && bulkChapterAssignMode === 'sequential_chapters' && Boolean(targetSubjectId);
        const sequentialPlan = isSequentialBulk
          ? previewChapterTargetForIndex(i, targetSubjectId, targetChapterId, 'sequential_chapters')
          : null;

        let mismatchWarning: string | null = null;
        if (!isSequentialBulk) {
          if (targetChapterId && matchingChap && matchingChap.id !== targetChapterId) {
            mismatchWarning = `Detected chapter ("${matchingChap.name}") differs from your selected chapter. Verify before saving.`;
          } else if (det.classNumber && det.classNumber !== targetClass) {
            mismatchWarning = `Detected Class ${det.classNumber} differs from your selected Class ${targetClass}. Verify before saving.`;
          }
        }

        const defaultType: MaterialType =
          modeHint === 'video' || uploaded.mimeType.startsWith('video/')
            ? 'video'
            : (det.materialType && det.materialType !== 'video' ? det.materialType : 'pdf_note');

        newPending.push({
          localId: makeSafeId('pending'),
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          fileSizeBytes: uploaded.fileSizeBytes,
          storageFileId: uploaded.storageFileId,
          fileUrl: uploaded.fileUrl,
          thumbnailUrl: '',
          curriculumId: isSequentialBulk ? targetCurriculum : detCurriculum,
          classNumber: isSequentialBulk ? targetClass : detClass,
          subjectId: isSequentialBulk ? targetSubjectId : (matchingSub?.id || targetSubjectId),
          chapterId: isSequentialBulk ? (sequentialPlan?.existing?.id || '') : (matchingChap?.id || targetChapterId),
          materialType: (det.materialType as MaterialType) || defaultType,
          title: det.title || uploaded.fileName.replace(/\.[^.]+$/, ''),
          description: det.description || '',
          durationSeconds: 0,
          allowDownload: true,
          aiDetected: Boolean(analyzeJson.aiUsed),
          aiConfidenceNote:
            uploaded.sourceType === 'google_drive'
              ? 'Saved to Google Drive with high-speed 1GB+ Cloud Streaming.'
              : isSequentialBulk && sequentialPlan
              ? `Auto-mapped #${i + 1} → Ch ${sequentialPlan.chapterNumber}${sequentialPlan.isNew ? ' (auto-created on save)' : `: ${sequentialPlan.name}`}`
              : (det.confidenceNote || analyzeJson.note || 'Saved permanently in Cloud Database. Review before publishing.'),
          mismatchWarning,
          sourceType: uploaded.sourceType,
        });
      }

      setPendingItems((prev) => [...prev, ...newPending]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingFiles(false);
      setUploadProgress(null);
      setDriveProgress(null);
    }
  };

  const handleSavePendingItem = async (item: PendingUploadItem, publishNow: boolean) => {
    if (!item.subjectId || !item.chapterId) {
      setUploadError('Please select a valid Subject and Chapter before saving this file.');
      return;
    }
    const ch = chapters.find((c) => c.id === item.chapterId);
    const id = makeSafeId('mat');
    await saveMaterial(
      {
        id,
        curriculumId: item.curriculumId,
        academicYear: targetYear,
        classNumber: item.classNumber,
        subjectId: item.subjectId,
        chapterId: item.chapterId,
        chapterNumber: ch?.chapterNumber,
        chapterName: ch?.name,
        title: item.title,
        description: item.description,
        materialType: item.materialType,
        sourceType: item.sourceType || (item.fileUrl.includes('drive.google.com') ? 'google_drive' : 'upload'),
        fileUrl: item.fileUrl,
        storageFileId: item.storageFileId,
        fileName: item.fileName,
        mimeType: item.mimeType,
        fileSizeBytes: item.fileSizeBytes,
        thumbnailUrl: item.thumbnailUrl,
        durationSeconds: item.durationSeconds,
        allowDownload: item.allowDownload,
        status: publishNow ? 'published' : 'draft',
        aiDetected: item.aiDetected,
        aiConfidenceNote: item.aiConfidenceNote,
        ownerId: user.uid,
      },
      true,
      pendingItems.length > 1 ? 'bulk_upload' : 'upload'
    );
    setPendingItems((prev) => prev.filter((p) => p.localId !== item.localId));
    setSyncMessage(`Saved "${item.title}" as ${publishNow ? 'Published' : 'Draft'}.`);
  };

  const handleApplySequentialChaptersToPending = (filterVideos: boolean) => {
    if (!targetSubjectId) {
      setUploadError('Select a Curriculum, Class, and Subject above first.');
      return;
    }
    setUploadError(null);
    let visibleIdx = 0;
    setPendingItems((prev) =>
      prev.map((p) => {
        const matchesTab = filterVideos ? p.materialType === 'video' : p.materialType !== 'video';
        if (!matchesTab) return p;
        const plan = previewChapterTargetForIndex(
          visibleIdx,
          targetSubjectId,
          targetChapterId,
          'sequential_chapters'
        );
        visibleIdx += 1;
        return {
          ...p,
          curriculumId: targetCurriculum,
          classNumber: targetClass,
          subjectId: targetSubjectId,
          chapterId: plan.existing?.id || '',
          mismatchWarning: null,
          aiConfidenceNote: `Mapped #${visibleIdx} → Ch ${plan.chapterNumber}${plan.isNew ? ' (auto-created on save)' : `: ${plan.name}`}`,
        };
      })
    );
    setSyncMessage('Mapped queued files sequentially: 1st → Ch 1, 2nd → Ch 2, 3rd → Ch 3...');
  };

  const handleApplyTargetToAllPending = (filterVideos: boolean) => {
    if (!targetSubjectId || !targetChapterId) {
      setUploadError('Select a Curriculum, Class, Subject, and Chapter above first.');
      return;
    }
    setUploadError(null);
    setPendingItems((prev) =>
      prev.map((p) => {
        const matchesTab = filterVideos ? p.materialType === 'video' : p.materialType !== 'video';
        if (!matchesTab) return p;
        return {
          ...p,
          curriculumId: targetCurriculum,
          classNumber: targetClass,
          subjectId: targetSubjectId,
          chapterId: targetChapterId,
          mismatchWarning: null,
        };
      })
    );
    setSyncMessage('Applied selected Curriculum, Class, Subject & Chapter to all queued files.');
  };

  const handleSaveAllPending = async (filterVideos: boolean, publishNow: boolean) => {
    const targets = pendingItems.filter((p) =>
      filterVideos ? p.materialType === 'video' : p.materialType !== 'video'
    );
    if (targets.length === 0) return;
    setSavingBulkPending(true);
    setUploadError(null);
    try {
      let savedCount = 0;
      const savedIds = new Set<string>();
      const createdChapterCache = new Map<number, Chapter>();

      for (let idx = 0; idx < targets.length; idx += 1) {
        const item = targets[idx];
        const effSub = item.subjectId || targetSubjectId;
        if (!effSub) {
          setUploadError(
            `Please select a Subject before bulk saving "${item.title}".`
          );
          break;
        }
        let resolvedChap: Chapter | undefined = item.chapterId
          ? chapters.find((c) => c.id === item.chapterId)
          : undefined;

        if (!resolvedChap) {
          if (bulkChapterAssignMode === 'sequential_chapters' || targets.length > 1) {
            resolvedChap = await ensureChapterForIndex(
              idx,
              effSub,
              item.curriculumId,
              item.classNumber,
              targetChapterId,
              'sequential_chapters',
              createdChapterCache
            );
          } else if (targetChapterId) {
            resolvedChap = chapters.find((c) => c.id === targetChapterId);
          }
        }

        if (!resolvedChap) {
          setUploadError(
            `Please select a Chapter before saving "${item.title}".`
          );
          break;
        }

        const id = makeSafeId('mat');
        await saveMaterial(
          {
            id,
            curriculumId: item.curriculumId,
            academicYear: targetYear,
            classNumber: item.classNumber,
            subjectId: effSub,
            chapterId: resolvedChap.id,
            chapterNumber: resolvedChap.chapterNumber,
            chapterName: resolvedChap.name,
            title: item.title.trim().slice(0, 195) || item.fileName.slice(0, 195),
            description: item.description.slice(0, 3900),
            materialType: item.materialType,
            sourceType:
              item.sourceType ||
              (item.fileUrl.includes('drive.google.com') ? 'google_drive' : 'upload'),
            fileUrl: item.fileUrl,
            storageFileId: item.storageFileId,
            fileName: item.fileName,
            mimeType: item.mimeType,
            fileSizeBytes: item.fileSizeBytes,
            thumbnailUrl: item.thumbnailUrl,
            durationSeconds: item.durationSeconds,
            allowDownload: item.allowDownload,
            status: publishNow ? 'published' : 'draft',
            aiDetected: item.aiDetected,
            aiConfidenceNote: item.aiConfidenceNote,
            ownerId: user.uid,
          },
          true,
          'bulk_upload'
        );
        savedIds.add(item.localId);
        savedCount += 1;
      }
      if (savedIds.size > 0) {
        setPendingItems((prev) => prev.filter((p) => !savedIds.has(p.localId)));
        setSyncMessage(
          `Saved ${savedCount} ${filterVideos ? 'video(s)' : 'document(s)'} across chapters in sequence as ${
            publishNow ? 'Published' : 'Draft'
          }.`
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Bulk save failed.');
    } finally {
      setSavingBulkPending(false);
    }
  };

  const handleSaveExternalLink = async (publishNow: boolean, forceType?: MaterialType) => {
    if (!linkUrl.trim() || !linkTitle.trim() || !targetSubjectId || !targetChapterId) {
      setUploadError('Please select Curriculum, Class, Subject, Chapter, Title, and URL.');
      return;
    }
    setUploadError(null);
    const effectiveType = forceType ?? linkType;
    const isDrive = isDriveUrl(linkUrl);
    const isYt = linkUrl.includes('youtube.com') || linkUrl.includes('youtu.be');
    const effectiveSourceType: SourceType = isDrive ? 'google_drive' : (isYt ? 'youtube' : 'external_url');
    const effectiveFileUrl = isDrive ? (extractDriveEmbedUrl(linkUrl) || linkUrl.trim()) : linkUrl.trim();
    const ch = chapters.find((c) => c.id === targetChapterId);
    const id = makeSafeId('mat');
    await saveMaterial(
      {
        id,
        curriculumId: targetCurriculum,
        academicYear: targetYear,
        classNumber: targetClass,
        subjectId: targetSubjectId,
        chapterId: targetChapterId,
        chapterNumber: ch?.chapterNumber,
        chapterName: ch?.name,
        title: linkTitle.trim(),
        description: linkDescription.trim(),
        materialType: effectiveType,
        sourceType: effectiveSourceType,
        fileUrl: effectiveFileUrl,
        thumbnailUrl: linkThumbUrl.trim(),
        durationSeconds: effectiveType === 'video' ? linkDurationMin * 60 : 0,
        allowDownload: linkAllowDownload,
        status: publishNow ? 'published' : 'draft',
        ownerId: user.uid,
      },
      true,
      'upload'
    );
    let autoSharedNote = '';
    if (isDrive && hasDriveAuthorization()) {
      const shareRes = await makeDriveFilePublic(linkUrl);
      if (shareRes.success) {
        autoSharedNote = ' & auto-shared publicly in Google Drive';
      }
    } else if (isDrive && !hasDriveAuthorization()) {
      autoSharedNote = ' (Tip: Connect Google Drive above & click Auto-Share so students do not get Request Access)';
    }

    const savedTitle = linkTitle.trim();
    setLinkUrl('');
    setLinkTitle('');
    setLinkDescription('');
    setLinkThumbUrl('');
    setSyncMessage(`Saved "${savedTitle}" as ${publishNow ? 'Published' : 'Draft'}${autoSharedNote}.`);
  };

  const handleSaveBulkLinks = async (publishNow: boolean, forceVideo: boolean) => {
    if (!targetSubjectId) {
      setUploadError('Please select Curriculum, Class, and Subject above first.');
      return;
    }
    if (bulkChapterAssignMode === 'same_chapter' && !targetChapterId) {
      setUploadError('Please select a target Chapter above first.');
      return;
    }
    const validRows = bulkLinkPreview.filter((row) => row.title.trim() && /^https?:\/\//i.test(row.url));
    if (validRows.length === 0) {
      setUploadError('Paste at least one valid http/https link first.');
      return;
    }
    setUploadError(null);
    setSavingBulkLinks(true);
    try {
      const createdChapterCache = new Map<number, Chapter>();
      let count = 0;
      for (let idx = 0; idx < validRows.length; idx += 1) {
        const row = validRows[idx];
        const targetCh = await ensureChapterForIndex(
          idx,
          targetSubjectId,
          targetCurriculum,
          targetClass,
          targetChapterId,
          bulkChapterAssignMode,
          createdChapterCache
        );
        const rawUrl = row.url.trim();
        const isDrive = isDriveUrl(rawUrl);
        const isYt = rawUrl.includes('youtube.com') || rawUrl.includes('youtu.be');
        const effectiveSourceType: SourceType = isDrive
          ? 'google_drive'
          : isYt
          ? 'youtube'
          : 'external_url';
        const effectiveFileUrl = isDrive
          ? extractDriveEmbedUrl(rawUrl) || rawUrl
          : rawUrl;
        const effectiveType: MaterialType = forceVideo ? 'video' : row.materialType;
        const id = makeSafeId('mat');
        await saveMaterial(
          {
            id,
            curriculumId: targetCurriculum,
            academicYear: targetYear,
            classNumber: targetClass,
            subjectId: targetSubjectId,
            chapterId: targetCh.id,
            chapterNumber: targetCh.chapterNumber,
            chapterName: targetCh.name,
            title: row.title.trim().slice(0, 195),
            description: linkDescription.trim().slice(0, 3900),
            materialType: effectiveType,
            sourceType: effectiveSourceType,
            fileUrl: effectiveFileUrl.slice(0, 995),
            thumbnailUrl: linkThumbUrl.trim().slice(0, 995),
            durationSeconds: effectiveType === 'video' ? Math.max(1, row.durationMin) * 60 : 0,
            allowDownload: linkAllowDownload,
            status: publishNow ? 'published' : 'draft',
            ownerId: user.uid,
          },
          true,
          'bulk_upload'
        );
        if (isDrive && hasDriveAuthorization()) {
          await makeDriveFilePublic(rawUrl);
        }
        count += 1;
      }
      setBulkLinksText('');
      setBulkLinkPreview([]);
      setLinkDescription('');
      setLinkThumbUrl('');
      const hasDriveLinks = validRows.some((r) => isDriveUrl(r.url));
      const driveSuffix = hasDriveLinks
        ? hasDriveAuthorization()
          ? ' (Google Drive files auto-shared publicly!)'
          : ' (Tip: Click "Auto-Share All Drive Files" above so students can open without Request Access!)'
        : '';
      const queueLen = getPendingSyncQueue().length;
      if (queueLen > 0) {
        setSyncMessage(
          `Added ${count} ${forceVideo ? 'video(s)' : 'PDF / document(s)'}! Saved locally and queued for automatic cloud sync.${driveSuffix}`
        );
      } else {
        setSyncMessage(
          bulkChapterAssignMode === 'sequential_chapters'
            ? `Added ${count} ${forceVideo ? 'video(s)' : 'PDF / document(s)'} into sequential Chapters (1 → 2 → 3...) as ${
                publishNow ? 'Published' : 'Draft'
              }.${driveSuffix}`
            : `Added ${count} ${forceVideo ? 'video(s)' : 'PDF / document(s)'} as ${
                publishNow ? 'Published' : 'Draft'
              }.${driveSuffix}`
        );
      }
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Bulk link import failed.';
      try {
        if (msg.startsWith('{') && msg.includes('"error"')) {
          const parsed = JSON.parse(msg);
          msg = parsed.error || msg;
        }
      } catch {
        // keep msg
      }
      setUploadError(msg);
    } finally {
      setSavingBulkLinks(false);
    }
  };

  const handleThumbnailUpload = async (localId: string, file: File | null) => {
    if (!file) return;
    try {
      const url = await uploadSingleFileToStorage(file);
      if (url) {
        setPendingItems((prev) =>
          prev.map((p) => (p.localId === localId ? { ...p, thumbnailUrl: url } : p))
        );
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Thumbnail upload failed');
    }
  };

  const handleReplaceMaterialFile = async (mat: Material, file: File | null) => {
    if (!file) return;
    setReplacingFile(true);
    setActionError(null);
    try {
      const prevCloudId =
        extractCloudFileId(mat.fileUrl) ||
        (mat.storageFileId?.startsWith('cf_') ? mat.storageFileId : null);
      const up = await uploadFileToFirestoreCloud(file, user.uid);
      const updated: Material = {
        ...mat,
        sourceType: 'upload',
        storageFileId: up.storageFileId,
        fileName: up.fileName,
        mimeType: up.mimeType,
        fileSizeBytes: up.fileSizeBytes,
        fileUrl: up.fileUrl,
      };
      await saveMaterial(updated, false, 'replace');
      if (prevCloudId) {
        await deleteCloudFileRecord(prevCloudId).catch(() => {});
      }
      setEditingMaterial(updated);
      setSyncMessage(`Replaced "${mat.title}" permanently in Cloud Database.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'File replacement failed.');
    } finally {
      setReplacingFile(false);
    }
  };

  const handleSaveTest = async (publishNow: boolean) => {
    if (!testTitle.trim() || !testSubjectId || testQuestionsDraft.length === 0) return;
    setSavingTest(true);
    try {
      const testId = makeSafeId('test');
      const status: PublishStatus = publishNow ? 'published' : 'draft';
      const questions: Omit<TestQuestion, 'createdAt'>[] = testQuestionsDraft
        .filter((q) => q.prompt.trim())
        .map((q, idx) => ({
          id: q.id,
          testId,
          order: idx + 1,
          questionType: q.questionType,
          prompt: q.prompt.trim(),
          options:
            q.questionType === 'mcq'
              ? q.optionsText
                  .split(',')
                  .map((o) => o.trim())
                  .filter(Boolean)
                  .slice(0, 8)
              : undefined,
          correctAnswer: q.correctAnswer.trim(),
          explanation: q.explanation.trim(),
          marks: Math.max(1, Number(q.marks) || 1),
          status,
          ownerId: user.uid,
        }));

      const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0) || 1;

      await saveTestWithQuestions(
        {
          id: testId,
          curriculumId: testCurriculum,
          academicYear: targetYear,
          classNumber: testClass,
          subjectId: testSubjectId,
          chapterId: testChapterId || undefined,
          title: testTitle.trim(),
          description: testDesc.trim(),
          category: testCategory,
          durationMinutes: Math.max(1, testDurationMin),
          totalMarks,
          passMarks: Math.min(testPassMarks, totalMarks),
          questionCount: questions.length,
          status,
          ownerId: user.uid,
        },
        questions,
        true
      );
      const savedTitle = testTitle.trim();
      setTestTitle('');
      setTestDesc('');
      setTestQuestionsDraft([
        {
          id: makeSafeId('q'),
          questionType: 'mcq',
          prompt: '',
          optionsText: 'Option A, Option B, Option C, Option D',
          correctAnswer: 'Option A',
          explanation: '',
          marks: 1,
        },
      ]);
      setSyncMessage(`Test "${savedTitle}" saved as ${status}.`);
    } finally {
      setSavingTest(false);
    }
  };

  // Filtered materials for Videos tab and PDF/Materials tab
  const filterMaterialList = (onlyVideos: boolean) =>
    materials.filter((m) => {
      if (onlyVideos && m.materialType !== 'video') return false;
      if (!onlyVideos && m.materialType === 'video') return false;
      if (contentFilterStatus !== 'all' && m.status !== contentFilterStatus) return false;
      if (!onlyVideos && contentFilterType !== 'all' && m.materialType !== contentFilterType) return false;
      if (contentSearch.trim()) {
        const q = contentSearch.toLowerCase();
        return (
          m.title.toLowerCase().includes(q) ||
          (m.chapterName && m.chapterName.toLowerCase().includes(q)) ||
          m.materialType.toLowerCase().includes(q)
        );
      }
      return true;
    });

  const videoMaterials = filterMaterialList(true);
  const studyMaterials = filterMaterialList(false);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Helper to jump from Chapter row directly to Video, PDF, or Test creation
  const jumpToChapterUpload = (ch: Chapter, destination: 'videos' | 'pdfs' | 'tests') => {
    if (destination === 'tests') {
      setTestCurriculum(ch.curriculumId);
      setTestClass(ch.classNumber);
      setTestSubjectId(ch.subjectId);
      setTestChapterId(ch.id);
      setTab('tests');
    } else {
      setTargetCurriculum(ch.curriculumId);
      setTargetClass(ch.classNumber);
      setTargetSubjectId(ch.subjectId);
      setTargetChapterId(ch.id);
      if (destination === 'videos') {
        setLinkType('video');
      } else {
        setLinkType('pdf_note');
      }
      setTab(destination);
    }
  };

  // Reusable Target Selector for Videos & PDFs tabs
  const renderTargetSelector = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-[#A0A8BC] mb-1">Curriculum</label>
        <select
          value={targetCurriculum}
          onChange={(e) => setTargetCurriculum(e.target.value as CurriculumId)}
          className={inputClass}
        >
          <option value="kerala_scert">Kerala State (SCERT)</option>
          <option value="cbse_ncert">CBSE (NCERT)</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-[#A0A8BC] mb-1">Academic Year</label>
        <select
          value={targetYear}
          onChange={(e) => setTargetYear(e.target.value)}
          className={inputClass}
        >
          {academicYears
            .filter((y) => y.curriculumId === targetCurriculum)
            .map((y) => (
              <option key={y.id} value={y.label}>{y.label}</option>
            ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-[#A0A8BC] mb-1">Class</label>
        <select
          value={targetClass}
          onChange={(e) => setTargetClass(Number(e.target.value))}
          className={inputClass}
        >
          {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
            <option key={c} value={c}>Class {c}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-[#A0A8BC] mb-1">Subject</label>
        <select
          value={targetSubjectId}
          onChange={(e) => setTargetSubjectId(e.target.value)}
          className={inputClass}
        >
          {uploadSubjects.length === 0 ? (
            <option value="">No subjects yet (Add in Subjects tab)</option>
          ) : (
            uploadSubjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))
          )}
        </select>
      </div>
      <div className="sm:col-span-2 lg:col-span-1">
        <label className="block text-xs font-medium text-slate-600 dark:text-[#A0A8BC] mb-1">Chapter</label>
        <select
          value={targetChapterId}
          onChange={(e) => setTargetChapterId(e.target.value)}
          className={inputClass}
        >
          {uploadChapters.length === 0 ? (
            <option value="">No chapters yet (Add in Chapters tab)</option>
          ) : (
            uploadChapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                Ch {ch.chapterNumber}: {ch.name}
              </option>
            ))
          )}
        </select>
      </div>
    </div>
  );

  // Reusable Pending Smart Upload Review Cards (Single & Bulk Queue Actions)
  const renderPendingCards = (filterVideos: boolean) => {
    const visiblePending = pendingItems.filter((p) =>
      filterVideos ? p.materialType === 'video' : p.materialType !== 'video'
    );
    if (visiblePending.length === 0) return null;

    return (
      <div className="space-y-4">
        <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-[#45C8FF]/40">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
              {visiblePending.length} {filterVideos ? 'Video' : 'Document'}{' '}
              {visiblePending.length === 1 ? 'File' : 'Files'} Ready to Save
            </div>
            <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">
              Save one by one below, or batch save / publish all {visiblePending.length} in sequence.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {visiblePending.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={savingBulkPending}
                  onClick={() => handleApplySequentialChaptersToPending(filterVideos)}
                  className="btn-3d px-3 min-h-[38px] text-xs font-medium rounded-xl border border-[#45C8FF]/50 bg-sky-50/70 dark:bg-[#4F8CFF]/15 text-sky-700 dark:text-[#45C8FF] cursor-pointer"
                >
                  1st → Ch 1, 2nd → Ch 2...
                </button>
                <button
                  type="button"
                  disabled={savingBulkPending}
                  onClick={() => handleApplyTargetToAllPending(filterVideos)}
                  className="btn-3d px-3 min-h-[38px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer"
                >
                  Same Chapter All
                </button>
              </>
            )}
            <button
              type="button"
              disabled={savingBulkPending}
              onClick={() => void handleSaveAllPending(filterVideos, false)}
              className="btn-3d px-3.5 min-h-[38px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer disabled:opacity-50"
            >
              {savingBulkPending ? 'Saving...' : `Save All Drafts (${visiblePending.length})`}
            </button>
            <button
              type="button"
              disabled={savingBulkPending}
              onClick={() => void handleSaveAllPending(filterVideos, true)}
              className="btn-3d btn-gradient-primary px-4 min-h-[38px] text-xs rounded-xl cursor-pointer disabled:opacity-50"
            >
              {savingBulkPending ? 'Publishing...' : `Publish All Now (${visiblePending.length})`}
            </button>
            <button
              type="button"
              disabled={savingBulkPending}
              onClick={() => {
                const toClear = pendingItems.filter((p) =>
                  filterVideos ? p.materialType === 'video' : p.materialType !== 'video'
                );
                toClear.forEach((p) => {
                  if (p.storageFileId.startsWith('cf_')) {
                    void deleteCloudFileRecord(p.storageFileId).catch(() => {});
                  }
                });
                setPendingItems((prev) =>
                  prev.filter((p) =>
                    filterVideos ? p.materialType !== 'video' : p.materialType === 'video'
                  )
                );
              }}
              className="px-2.5 min-h-[38px] text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Clear All
            </button>
          </div>
        </div>

        {visiblePending.map((item) => {
          const itemSubjects = subjects.filter(
            (s) => s.curriculumId === item.curriculumId && s.classNumber === item.classNumber
          );
          const itemChapters = chapters.filter((c) => c.subjectId === item.subjectId);
          return (
            <div key={item.localId} className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                Uploaded: {item.fileName} · {formatBytes(item.fileSizeBytes)} · {item.aiConfidenceNote}
              </div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF] mt-0.5">
                Review Detected Metadata Before Saving
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                if (item.storageFileId.startsWith('cf_')) {
                  void deleteCloudFileRecord(item.storageFileId).catch(() => {});
                }
                setPendingItems((prev) => prev.filter((p) => p.localId !== item.localId));
              }}
              className="text-xs text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              Discard
            </button>
          </div>

          {item.mismatchWarning && (
            <div className="p-3 rounded-xl border border-amber-300 dark:border-[#E7C84B]/40 bg-amber-50 dark:bg-[#E7C84B]/10 text-xs text-amber-900 dark:text-[#E7C84B] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{item.mismatchWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Curriculum</label>
              <select
                value={item.curriculumId}
                onChange={(e) => {
                  const cId = e.target.value as CurriculumId;
                  setPendingItems((prev) =>
                    prev.map((p) => (p.localId === item.localId ? { ...p, curriculumId: cId, subjectId: '', chapterId: '' } : p))
                  );
                }}
                className={inputClass}
              >
                <option value="kerala_scert">Kerala State (SCERT)</option>
                <option value="cbse_ncert">CBSE (NCERT)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Class</label>
              <select
                value={item.classNumber}
                onChange={(e) => {
                  const cls = Number(e.target.value);
                  setPendingItems((prev) =>
                    prev.map((p) => (p.localId === item.localId ? { ...p, classNumber: cls, subjectId: '', chapterId: '' } : p))
                  );
                }}
                className={inputClass}
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>Class {c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Subject</label>
              <select
                value={item.subjectId}
                onChange={(e) => {
                  const sId = e.target.value;
                  const firstChap = chapters.find((c) => c.subjectId === sId)?.id || '';
                  setPendingItems((prev) =>
                    prev.map((p) =>
                      p.localId === item.localId ? { ...p, subjectId: sId, chapterId: firstChap } : p
                    )
                  );
                }}
                className={inputClass}
              >
                {itemSubjects.length === 0 ? (
                  <option value="">No subjects for this class</option>
                ) : (
                  itemSubjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Chapter</label>
              <select
                value={item.chapterId}
                onChange={(e) => {
                  const chId = e.target.value;
                  setPendingItems((prev) =>
                    prev.map((p) => (p.localId === item.localId ? { ...p, chapterId: chId } : p))
                  );
                }}
                className={inputClass}
              >
                {itemChapters.length === 0 ? (
                  <option value="">No chapters yet</option>
                ) : (
                  itemChapters.map((c) => (
                    <option key={c.id} value={c.id}>Ch {c.chapterNumber}: {c.name}</option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Material Type</label>
              <select
                value={item.materialType}
                onChange={(e) => {
                  const mt = e.target.value as MaterialType;
                  setPendingItems((prev) =>
                    prev.map((p) => (p.localId === item.localId ? { ...p, materialType: mt } : p))
                  );
                }}
                className={inputClass}
              >
                {Object.entries(MATERIAL_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v.en}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Title</label>
              <input
                type="text"
                value={item.title}
                onChange={(e) =>
                  setPendingItems((prev) =>
                    prev.map((p) => (p.localId === item.localId ? { ...p, title: e.target.value } : p))
                  )
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Thumbnail Image (Optional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleThumbnailUpload(item.localId, e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 dark:text-[#A0A8BC]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-[#4F8CFF]/15">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#A0A8BC]">
              <input
                type="checkbox"
                checked={item.allowDownload}
                onChange={(e) =>
                  setPendingItems((prev) =>
                    prev.map((p) =>
                      p.localId === item.localId ? { ...p, allowDownload: e.target.checked } : p
                    )
                  )
                }
              />
              Allow Student Download
            </label>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => void handleSavePendingItem(item, false)}
                className="btn-3d flex-1 sm:flex-none px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] text-slate-800 dark:text-[#F5F7FF] cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => void handleSavePendingItem(item, true)}
                className="btn-3d btn-gradient-primary flex-1 sm:flex-none px-4 min-h-[42px] text-xs rounded-xl cursor-pointer"
              >
                Save & Publish Now
              </button>
            </div>
          </div>
        </div>
      );
        })}
      </div>
    );
  };

  const parseReadableError = (err: unknown, fallback: string): string => {
    let msg = err instanceof Error ? err.message : fallback;
    try {
      if (msg.startsWith('{') && msg.includes('"error"')) {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed.error) msg = parsed.error;
      }
    } catch {
      // keep raw msg
    }
    return msg || fallback;
  };

  const handleDeleteMaterial = async (m: Material) => {
    setDeletingMaterialId(m.id);
    setUploadError(null);
    setActionError(null);
    try {
      await deleteMaterialRecord(m);
      setSelectedMaterialIds((prev) => prev.filter((id) => id !== m.id));
      if (editingMaterial?.id === m.id) setEditingMaterial(null);
      if (activePdfMaterial?.id === m.id) setActivePdfMaterial(null);
      if (activeVideoMaterial?.id === m.id) setActiveVideoMaterial(null);
      setSyncMessage(`Deleted "${m.title}".`);
    } catch (err) {
      const msg = parseReadableError(err, `Could not delete "${m.title}".`);
      setUploadError(msg);
      setActionError(msg);
    } finally {
      setDeletingMaterialId(null);
    }
  };

  const handleBulkDeleteSelectedMaterials = async (list: Material[]) => {
    const targets = list.filter((m) => selectedMaterialIds.includes(m.id));
    if (targets.length === 0) return;
    setBulkDeletingMaterials(true);
    setUploadError(null);
    setActionError(null);
    try {
      const res = await deleteMaterialsBulk(targets);
      const deletedSet = new Set(targets.map((t) => t.id));
      setSelectedMaterialIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      setConfirmBulkDelete(false);
      if (editingMaterial && deletedSet.has(editingMaterial.id)) setEditingMaterial(null);
      if (activePdfMaterial && deletedSet.has(activePdfMaterial.id)) setActivePdfMaterial(null);
      if (activeVideoMaterial && deletedSet.has(activeVideoMaterial.id)) setActiveVideoMaterial(null);
      if (res.deletedCount > 0) {
        setSyncMessage(`Deleted ${res.deletedCount} item(s).`);
      }
      if (res.errors.length > 0) {
        const msg = parseReadableError(new Error(res.errors[0]), 'Some items could not be deleted.');
        setUploadError(msg);
        setActionError(msg);
      }
    } catch (err) {
      const msg = parseReadableError(err, 'Bulk delete failed.');
      setUploadError(msg);
      setActionError(msg);
    } finally {
      setBulkDeletingMaterials(false);
    }
  };

  const handleToggleMaterialPublishSafe = async (m: Material) => {
    setUploadError(null);
    setActionError(null);
    try {
      await toggleMaterialPublish(m);
      setSyncMessage(
        m.status === 'published' ? `Unpublished "${m.title}".` : `Published "${m.title}".`
      );
    } catch (err) {
      const msg = parseReadableError(err, `Could not update "${m.title}".`);
      setUploadError(msg);
      setActionError(msg);
    }
  };

  // Reusable Material List + Search/Filter + Edit Modal
  const renderMaterialManager = (list: Material[], showTypeFilter: boolean, emptyText: string) => {
    const listIds = list.map((m) => m.id);
    const selectedInListCount = listIds.filter((id) => selectedMaterialIds.includes(id)).length;
    const allInListSelected = list.length > 0 && selectedInListCount === list.length;

    return (
    <div className="space-y-4">
      <div className="glass-card rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={contentSearch}
          onChange={(e) => setContentSearch(e.target.value)}
          placeholder="Search by title, chapter, or type..."
          className="w-full sm:flex-1 sm:min-w-[200px] px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
        />
        {showTypeFilter && (
          <select
            value={contentFilterType}
            onChange={(e) => setContentFilterType(e.target.value as 'all' | MaterialType)}
            className="px-3 min-h-[40px] text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
          >
            <option value="all">All Material Types</option>
            {PDF_MATERIAL_TYPES.map((mt) => (
              <option key={mt} value={mt}>{MATERIAL_TYPE_LABELS[mt].en}</option>
            ))}
          </select>
        )}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#070912]/80 rounded-lg border border-slate-200 dark:border-[#4F8CFF]/20 w-full sm:w-auto">
          {(['all', 'published', 'draft'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setContentFilterStatus(st)}
              className={`flex-1 sm:flex-none px-3 min-h-[34px] text-xs font-medium rounded-md capitalize cursor-pointer ${
                contentFilterStatus === st
                  ? 'bg-white dark:bg-[#171D30] text-slate-900 dark:text-[#45C8FF] shadow-sm'
                  : 'text-slate-600 dark:text-[#A0A8BC]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {syncMessage && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-[#45C8FF]/40 bg-emerald-50 dark:bg-[#45C8FF]/10 text-xs text-emerald-900 dark:text-[#45C8FF] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{syncMessage}</span>
          </div>
          <button type="button" onClick={() => setSyncMessage(null)} className="underline shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {list.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-[#A0A8BC] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allInListSelected}
              onChange={(e) => {
                setConfirmBulkDelete(false);
                if (e.target.checked) {
                  setSelectedMaterialIds((prev) => Array.from(new Set([...prev, ...listIds])));
                } else {
                  const idSet = new Set(listIds);
                  setSelectedMaterialIds((prev) => prev.filter((id) => !idSet.has(id)));
                }
              }}
            />
            <span>
              Select All ({list.length})
              {selectedInListCount > 0 ? ` · ${selectedInListCount} selected` : ''}
            </span>
          </label>

          {selectedInListCount > 0 && (
            <div className="flex items-center gap-2">
              {confirmBulkDelete ? (
                <>
                  <button
                    type="button"
                    disabled={bulkDeletingMaterials}
                    onClick={() => void handleBulkDeleteSelectedMaterials(list)}
                    className="px-3 min-h-[34px] text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-50"
                  >
                    {bulkDeletingMaterials ? 'Deleting...' : `Confirm Delete (${selectedInListCount})`}
                  </button>
                  <button
                    type="button"
                    disabled={bulkDeletingMaterials}
                    onClick={() => setConfirmBulkDelete(false)}
                    className="px-2.5 min-h-[34px] text-xs rounded-lg border border-slate-300 dark:border-[#4F8CFF]/30 cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[34px] text-xs font-medium rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Selected ({selectedInListCount})
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {editingMaterial && (
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4 ring-1 ring-[#45C8FF]/50">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
              Edit Material: {editingMaterial.title}
            </h3>
            <button
              type="button"
              onClick={() => setEditingMaterial(null)}
              className="text-xs text-slate-500 dark:text-[#A0A8BC] hover:text-[#45C8FF] shrink-0 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Title</label>
              <input
                type="text"
                value={editingMaterial.title}
                onChange={(e) => setEditingMaterial({ ...editingMaterial, title: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Material Type</label>
              <select
                value={editingMaterial.materialType}
                onChange={(e) =>
                  setEditingMaterial({ ...editingMaterial, materialType: e.target.value as MaterialType })
                }
                className={inputClass}
              >
                {Object.entries(MATERIAL_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v.en}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Description</label>
              <textarea
                rows={2}
                value={editingMaterial.description || ''}
                onChange={(e) => setEditingMaterial({ ...editingMaterial, description: e.target.value })}
                className={textareaClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Replace Uploaded File</label>
              <input
                type="file"
                disabled={replacingFile}
                onChange={(e) => void handleReplaceMaterialFile(editingMaterial, e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 dark:text-[#A0A8BC]"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#A0A8BC] min-h-[40px]">
                <input
                  type="checkbox"
                  checked={editingMaterial.allowDownload}
                  onChange={(e) =>
                    setEditingMaterial({ ...editingMaterial, allowDownload: e.target.checked })
                  }
                />
                Allow Download
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={async () => {
                await saveMaterial(editingMaterial, false, 'edit');
                setEditingMaterial(null);
                setSyncMessage('Material updated permanently across devices.');
              }}
              className="btn-3d btn-gradient-primary w-full sm:w-auto px-4 min-h-[42px] text-xs rounded-xl cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </div>
      )}

      <div className="glass-card rounded-2xl overflow-hidden">
        {list.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">{emptyText}</div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
              {list.map((m) => {
                const sub = subjectMap.get(m.subjectId);
                const ch = chapterMap.get(m.chapterId);
                const isSelected = selectedMaterialIds.includes(m.id);
                const isDeleting = deletingMaterialId === m.id;
                return (
                  <div key={m.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            setConfirmBulkDelete(false);
                            setSelectedMaterialIds((prev) =>
                              e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                            );
                          }}
                          className="mt-1 shrink-0"
                          aria-label={`Select ${m.title}`}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] line-clamp-2">
                            {m.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>{m.curriculumId === 'kerala_scert' ? 'SCERT' : 'CBSE'} · Class {m.classNumber}</span>
                            {sub ? <span>· {sub.name}</span> : null}
                            {ch ? <span>· Ch {ch.chapterNumber}</span> : null}
                            <span>· {MATERIAL_TYPE_LABELS[m.materialType].en}</span>
                            {m.sourceType === 'google_drive' && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 border border-sky-500/30 text-[10px] font-medium">
                                <HardDrive className="w-2.5 h-2.5" />
                                Drive {m.fileSizeBytes ? formatBytes(m.fileSizeBytes) : '1GB Cloud'}
                              </span>
                            )}
                            {m.sourceType === 'youtube' && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-medium">
                                YouTube
                              </span>
                            )}
                            {isItemPendingSync(m.id) && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-medium">
                                ⚡ Pending Cloud Sync
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          m.status === 'published'
                            ? 'text-emerald-700 dark:text-[#45C8FF]'
                            : 'text-amber-700 dark:text-[#E7C84B]'
                        }`}
                      >
                        {m.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (m.materialType === 'video') {
                            setActiveVideoMaterial(m);
                            setRoute('videos');
                          } else {
                            setActivePdfMaterial(m);
                            setRoute('library');
                          }
                        }}
                        title="Preview"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingMaterial(m)}
                        title="Edit"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleMaterialPublishSafe(m)}
                        className="flex-1 min-h-[40px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                      >
                        {m.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting || bulkDeletingMaterials}
                        onClick={() => void handleDeleteMaterial(m)}
                        title="Delete"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                      >
                        {isDeleting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-[#4F8CFF]/20 text-xs text-slate-500 dark:text-[#A0A8BC]">
                  <tr>
                    <th className="w-10 px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={allInListSelected}
                        onChange={(e) => {
                          setConfirmBulkDelete(false);
                          if (e.target.checked) {
                            setSelectedMaterialIds((prev) => Array.from(new Set([...prev, ...listIds])));
                          } else {
                            const idSet = new Set(listIds);
                            setSelectedMaterialIds((prev) => prev.filter((id) => !idSet.has(id)));
                          }
                        }}
                        aria-label="Select all materials"
                      />
                    </th>
                    <th className="text-left px-4 py-3 font-medium">Title</th>
                    <th className="text-left px-4 py-3 font-medium">Curriculum · Class · Chapter</th>
                    <th className="text-left px-4 py-3 font-medium">Type</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                    <th className="text-right px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                  {list.map((m) => {
                    const sub = subjectMap.get(m.subjectId);
                    const ch = chapterMap.get(m.chapterId);
                    const isSelected = selectedMaterialIds.includes(m.id);
                    const isDeleting = deletingMaterialId === m.id;
                    return (
                      <tr key={m.id}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              setConfirmBulkDelete(false);
                              setSelectedMaterialIds((prev) =>
                                e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                              );
                            }}
                            aria-label={`Select ${m.title}`}
                          />
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-[#F5F7FF]">{m.title}</td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                          {m.curriculumId === 'kerala_scert' ? 'SCERT' : 'CBSE'} · Class {m.classNumber}
                          {sub ? ` · ${sub.name}` : ''}
                          {ch ? ` · Ch ${ch.chapterNumber}` : ''}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 dark:text-[#A0A8BC]">
                          <div>{MATERIAL_TYPE_LABELS[m.materialType].en}</div>
                          {m.sourceType === 'google_drive' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 border border-sky-500/30 text-[10px] font-medium mt-1">
                              <HardDrive className="w-2.5 h-2.5" />
                              Drive {m.fileSizeBytes ? formatBytes(m.fileSizeBytes) : '1GB Cloud'}
                            </span>
                          )}
                          {m.sourceType === 'youtube' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-medium mt-1">
                              YouTube
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={
                              m.status === 'published'
                                ? 'text-emerald-700 dark:text-[#45C8FF] font-medium'
                                : 'text-amber-700 dark:text-[#E7C84B] font-medium'
                            }
                          >
                            {m.status === 'published' ? 'Published' : 'Draft'}
                          </span>
                          {isItemPendingSync(m.id) && (
                            <div className="mt-1">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-medium">
                                ⚡ Pending Cloud Sync
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              if (m.materialType === 'video') {
                                setActiveVideoMaterial(m);
                                setRoute('videos');
                              } else {
                                setActivePdfMaterial(m);
                                setRoute('library');
                              }
                            }}
                            title="Preview"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMaterial(m)}
                            title="Edit"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleMaterialPublishSafe(m)}
                            className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                          >
                            {m.status === 'published' ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting || bulkDeletingMaterials}
                            onClick={() => void handleDeleteMaterial(m)}
                            title="Delete"
                            className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                          >
                            {isDeleting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Header & 8 Dedicated Admin Tabs */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-[#4F8CFF]/20 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-sky-700 dark:text-[#45C8FF]">
              Owner Admin Dashboard · Permanent Cloud Firestore Sync
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
              {siteSettings.siteName} — Control Center
            </h1>
          </div>
          <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
            {subjects.length} Subjects · {chapters.length} Chapters · {materials.length} Materials
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#101526]/90 p-1.5 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 w-full overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'curriculum', label: 'Curriculum & Branding' },
              { id: 'classes', label: 'Classes (1–10)' },
              { id: 'subjects', label: 'Subjects' },
              { id: 'chapters', label: 'Chapters' },
              { id: 'videos', label: 'Videos' },
              { id: 'pdfs', label: 'PDFs & Materials' },
              { id: 'tests', label: 'Online Tests' },
            ] as { id: OwnerTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 min-h-[40px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'btn-gradient-primary shadow-sm'
                  : 'text-slate-600 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:bg-white/60 dark:hover:bg-[#171D30]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {syncMessage && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-[#45C8FF]/40 bg-emerald-50 dark:bg-[#45C8FF]/10 text-xs text-emerald-900 dark:text-[#45C8FF] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{syncMessage}</span>
          </div>
          <button type="button" onClick={() => setSyncMessage(null)} className="underline shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: DASHBOARD OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6 sm:space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setTab('subjects')}
              className="btn-3d btn-gradient-primary inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs rounded-xl cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Manage Subjects
            </button>
            <button
              type="button"
              onClick={() => setTab('chapters')}
              className="btn-3d btn-gradient-purple inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs rounded-xl cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Manage Chapters
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadMode('file');
                setTab('videos');
              }}
              className="btn-3d inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] hover:border-[#45C8FF] cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-[#45C8FF]" />
              Add Video / YouTube
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadMode('file');
                setTab('pdfs');
              }}
              className="btn-3d inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] hover:border-[#45C8FF] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#4F8CFF]" />
              Upload PDFs / Notes
            </button>
            <button
              type="button"
              onClick={() => setTab('tests')}
              className="btn-3d inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] hover:border-[#E7C84B] cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#E7C84B]" />
              Create Online Test
            </button>
          </div>

          {/* 12-Metric Inventory Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3 sm:gap-4">
            {[
              { label: 'Total Classes', val: classes.length },
              { label: 'Total Subjects', val: subjects.length },
              { label: 'Total Chapters', val: chapters.length },
              { label: 'Total Videos', val: videoCount },
              { label: 'Total PDFs', val: pdfCount },
              { label: 'Total Notes', val: noteCount },
              { label: 'Textbooks', val: textbookCount },
              { label: 'Question Papers', val: qpCount },
              { label: 'Total Tests', val: tests.length },
              { label: 'Published', val: publishedCount },
              { label: 'Drafts', val: draftCount },
              { label: 'Cloud Storage', val: formatBytes(storageStats.totalBytes + driveStorageBytes) },
            ].map((stat) => (
              <div key={stat.label} className="glass-card card-lift rounded-xl p-3.5 sm:p-4">
                <div className="text-xs text-slate-500 dark:text-[#A0A8BC]">{stat.label}</div>
                <div className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-[#F5F7FF] mt-1 tabular-nums">
                  {stat.val}
                </div>
              </div>
            ))}
          </div>

          {/* Existing AI Connection Status Card */}
          <div className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                <Sparkles className="w-4 h-4 text-sky-600 dark:text-[#A855F7] shrink-0" />
                <span>Existing AI Integration Status</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-[#A0A8BC]">
                {aiStatus.verified
                  ? `Verified & Connected (${aiStatus.providerMode === 'existing_ai' ? aiStatus.endpointHost : 'Server AI Connector'})`
                  : aiStatus.configured
                  ? `Configured (${aiStatus.providerMode === 'existing_ai' ? aiStatus.endpointHost : 'Server AI Connector'}) — click Verify Connection to test live.`
                  : 'Not configured yet. Add EXISTING_AI_ENDPOINT and EXISTING_AI_API_KEY (or GEMINI_API_KEY) in server Secrets.'}
              </p>
              {aiStatus.lastError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{aiStatus.lastError}</p>
              )}
            </div>
            <button
              type="button"
              disabled={verifyingAi}
              onClick={() => void handleVerifyAi()}
              className="btn-3d inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] hover:border-[#45C8FF] cursor-pointer w-full sm:w-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${verifyingAi ? 'animate-spin' : ''}`} />
              <span>{verifyingAi ? 'Verifying...' : 'Verify AI Connection'}</span>
            </button>
          </div>

          {/* Upload History */}
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                Upload & Activity History
              </h2>
              <span className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                {uploadHistory.length} records
              </span>
            </div>
            {uploadHistory.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-[#A0A8BC]">
                No upload logs yet. Uploaded and published materials will be logged here automatically.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                  {uploadHistory.slice(0, 20).map((log) => (
                    <div key={log.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">{log.title}</div>
                        <div className="text-xs text-slate-500 dark:text-[#A0A8BC] capitalize mt-0.5">
                          {log.action.replace('_', ' ')} · {log.materialType} · {log.status}
                        </div>
                      </div>
                      <span className="font-mono-tabular text-xs text-slate-500 dark:text-[#45C8FF] shrink-0">
                        {formatBytes(log.fileSizeBytes)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 dark:border-[#4F8CFF]/20 text-xs text-slate-500 dark:text-[#A0A8BC]">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-medium">Action</th>
                        <th className="text-left px-4 py-2.5 font-medium">Title</th>
                        <th className="text-left px-4 py-2.5 font-medium">Type</th>
                        <th className="text-left px-4 py-2.5 font-medium">Status</th>
                        <th className="text-right px-4 py-2.5 font-medium">Size</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                      {uploadHistory.slice(0, 20).map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-2.5 capitalize text-xs font-medium">{log.action.replace('_', ' ')}</td>
                          <td className="px-4 py-2.5 text-slate-900 dark:text-[#F5F7FF]">{log.title}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-[#A0A8BC]">{log.materialType}</td>
                          <td className="px-4 py-2.5 text-xs">{log.status}</td>
                          <td className="px-4 py-2.5 text-right font-mono-tabular text-xs text-slate-600 dark:text-[#45C8FF]">
                            {formatBytes(log.fileSizeBytes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CURRICULUM, BRANDING & DATABASE SYNC */}
      {tab === 'curriculum' && (
        <div className="space-y-6">
          {/* Site Branding Card */}
          <div className="glass-card rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  <Globe className="w-4 h-4 text-[#45C8FF]" />
                  <span>Website Name & Logo Settings</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                  Configure the brand name, tagline, and custom logo displayed across desktop, tablet, and mobile navigation.
                </p>
              </div>
              {brandLogoUrl && (
                <CloudMediaImg
                  src={brandLogoUrl}
                  alt="Site Logo Preview"
                  className="w-11 h-11 rounded-xl object-cover border border-[#45C8FF]/40"
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                  Website Name
                </label>
                <input
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="Smart Study Hub"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={brandTagline}
                  onChange={(e) => setBrandTagline(e.target.value)}
                  placeholder="Kerala SCERT & CBSE Classes 1–10"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                  Logo URL (or upload permanently below)
                </label>
                <input
                  type="text"
                  value={brandLogoUrl}
                  onChange={(e) => setBrandLogoUrl(e.target.value)}
                  placeholder="https://... or uploaded cloud logo"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                  Upload Logo Image (PNG, JPG, WebP)
                </label>
                <label className="btn-3d inline-flex items-center gap-2 px-4 min-h-[42px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-[#45C8FF]" />
                  <span>{uploadingLogo ? 'Uploading logo...' : 'Choose Logo File'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingLogo}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingLogo(true);
                      try {
                        const url = await uploadSingleFileToStorage(file);
                        if (url) setBrandLogoUrl(url);
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Logo upload failed');
                      } finally {
                        setUploadingLogo(false);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                  Custom AI Website URL (Your Created AI Link)
                </label>
                <input
                  type="url"
                  value={customAiUrl}
                  onChange={(e) => setCustomAiUrl(e.target.value)}
                  placeholder="https://mr-tech-ai-1.ai.studio/"
                  className={inputClass}
                />
                <p className="text-[11px] text-slate-500 dark:text-[#A0A8BC] mt-1">
                  When students or you click the floating AI widget, it opens your created AI website with an instant &ldquo;Back&rdquo; button.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={savingBrand || !brandName.trim()}
                onClick={async () => {
                  setSavingBrand(true);
                  try {
                    await saveSiteSettingsRecord({
                      siteName: brandName.trim(),
                      tagline: brandTagline.trim(),
                      logoUrl: brandLogoUrl.trim(),
                      customAiUrl: customAiUrl.trim(),
                    });
                    setSyncMessage('Website branding & Custom AI URL updated globally.');
                  } finally {
                    setSavingBrand(false);
                  }
                }}
                className="btn-3d btn-gradient-primary px-5 min-h-[42px] text-xs rounded-xl cursor-pointer"
              >
                {savingBrand ? 'Saving...' : 'Save Website Branding & Custom AI'}
              </button>
            </div>
          </div>

          {/* Database Sync & Legacy Cleanup */}
          <div className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                Preloaded Classes & Database Maintenance
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                Syncs the 20 preloaded Classes (Kerala SCERT 1–10 & CBSE 1–10) and cleans any leftover placeholder chapter entries.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={async () => {
                  const count = await syncSeedToCloud();
                  setSyncMessage(`Synced ${count} preloaded curriculum/class records to Firestore.`);
                }}
                className="btn-3d inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer flex-1 sm:flex-none"
              >
                <Database className="w-3.5 h-3.5 text-[#45C8FF]" />
                Sync Classes 1–10 to Cloud
              </button>
              <button
                type="button"
                onClick={async () => {
                  const deleted = await cleanupPlaceholderChapters();
                  setSyncMessage(
                    deleted > 0
                      ? `Removed ${deleted} legacy placeholder chapter(s).`
                      : 'No legacy placeholder chapters found.'
                  );
                }}
                className="btn-3d inline-flex items-center justify-center gap-2 px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#A855F7]/40 bg-white/70 dark:bg-[#171D30] cursor-pointer flex-1 sm:flex-none"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#A855F7]" />
                Clean Placeholder Chapters
              </button>
            </div>
          </div>

          {/* Editions & Academic Years */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                Textbook Editions by Board
              </h3>
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={scertEdition}
                    onChange={(e) => setScertEdition(e.target.value)}
                    placeholder="Kerala SCERT Edition (e.g. Revised 2025)"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await updateCurriculumEdition('kerala_scert', scertEdition);
                      setSyncMessage('Kerala SCERT edition updated.');
                    }}
                    className="btn-3d btn-gradient-primary px-4 min-h-[42px] text-xs rounded-lg shrink-0 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cbseEdition}
                    onChange={(e) => setCbseEdition(e.target.value)}
                    placeholder="CBSE NCERT Edition (e.g. Rationalised 2025-26)"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await updateCurriculumEdition('cbse_ncert', cbseEdition);
                      setSyncMessage('CBSE NCERT edition updated.');
                    }}
                    className="btn-3d btn-gradient-primary px-4 min-h-[42px] text-xs rounded-lg shrink-0 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                Add Academic Year
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={newYearBoard}
                  onChange={(e) => setNewYearBoard(e.target.value as CurriculumId)}
                  className={inputClass}
                >
                  <option value="kerala_scert">Kerala State (SCERT)</option>
                  <option value="cbse_ncert">CBSE (NCERT)</option>
                </select>
                <input
                  type="text"
                  value={newYearLabel}
                  onChange={(e) => setNewYearLabel(e.target.value)}
                  placeholder="e.g. 2027-28"
                  className={inputClass}
                />
              </div>
              <input
                type="text"
                value={newYearEdition}
                onChange={(e) => setNewYearEdition(e.target.value)}
                placeholder="Textbook Edition note (optional)"
                className={inputClass}
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newYearLabel.trim()) return;
                  await saveAcademicYearRecord({
                    id: makeSafeId(`${newYearBoard}_yr`),
                    curriculumId: newYearBoard,
                    label: newYearLabel.trim(),
                    edition: newYearEdition.trim() || undefined,
                    isCurrent: false,
                    isPublic: true,
                  });
                  setNewYearLabel('');
                  setNewYearEdition('');
                  setSyncMessage('Academic Year saved permanently.');
                }}
                className="btn-3d btn-gradient-primary w-full min-h-[42px] text-xs rounded-xl cursor-pointer"
              >
                Save Academic Year
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRELOADED CLASSES (1–10) */}
      {tab === 'classes' && (
        <div className="space-y-6">
          {(
            [
              { id: 'kerala_scert' as CurriculumId, title: 'Kerala State (SCERT) — Classes 1 to 10' },
              { id: 'cbse_ncert' as CurriculumId, title: 'CBSE (NCERT) — Classes 1 to 10' },
            ] as const
          ).map((board) => (
            <section key={board.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  {board.title}
                </h2>
                <span className="text-xs text-slate-500 dark:text-[#45C8FF]">10 Preloaded Classes</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {Array.from({ length: 10 }, (_, idx) => idx + 1).map((clsNum) => {
                  const clsSubjects = subjects.filter(
                    (s) => s.curriculumId === board.id && s.classNumber === clsNum
                  );
                  const clsChapters = chapters.filter(
                    (c) => c.curriculumId === board.id && c.classNumber === clsNum
                  );
                  const clsMaterials = materials.filter(
                    (m) => m.curriculumId === board.id && m.classNumber === clsNum
                  );
                  return (
                    <div key={`${board.id}_${clsNum}`} className="glass-card card-lift rounded-xl p-4 flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-slate-500 dark:text-[#A0A8BC]">
                            {board.id === 'kerala_scert' ? 'SCERT' : 'CBSE'}
                          </div>
                          <div className="font-display text-lg font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                            Class {clsNum}
                          </div>
                        </div>
                        <GraduationCap className="w-5 h-5 text-sky-600 dark:text-[#45C8FF]" />
                      </div>
                      <div className="text-xs text-slate-600 dark:text-[#A0A8BC] tabular-nums space-y-0.5">
                        <div>{clsSubjects.length} subjects · {clsChapters.length} chapters</div>
                        <div>{clsMaterials.length} uploaded resources</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrBoard(board.id);
                          setCurrClass(clsNum);
                          setTab('subjects');
                        }}
                        className="btn-3d btn-gradient-primary w-full min-h-[38px] text-xs rounded-lg cursor-pointer"
                      >
                        Manage Subjects →
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* TAB 4: OWNER-MANAGED SUBJECTS */}
      {tab === 'subjects' && (
        <div className="space-y-6">
          {/* Curriculum & Class Selector Bar */}
          <div className="glass-card rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Curriculum</label>
              <select
                value={currBoard}
                onChange={(e) => setCurrBoard(e.target.value as CurriculumId)}
                className={inputClass}
              >
                <option value="kerala_scert">Kerala State (SCERT)</option>
                <option value="cbse_ncert">CBSE (NCERT)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Class (1–10)</label>
              <select
                value={currClass}
                onChange={(e) => setCurrClass(Number(e.target.value))}
                className={inputClass}
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>Class {c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Add New Subject Form */}
            <div className="lg:col-span-5 glass-card rounded-2xl p-4 sm:p-5 space-y-3.5">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                Add Subject ({currBoard === 'kerala_scert' ? 'SCERT' : 'CBSE'} · Class {currClass})
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Subject Name *</label>
                <input
                  type="text"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  placeholder="e.g. Mathematics, Physics, Malayalam"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Malayalam Name</label>
                  <input
                    type="text"
                    value={newSubjectNameMl}
                    onChange={(e) => setNewSubjectNameMl(e.target.value)}
                    placeholder="Optional"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Code</label>
                  <input
                    type="text"
                    value={newSubjectCode}
                    onChange={(e) => setNewSubjectCode(e.target.value)}
                    placeholder="e.g. MATH"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Medium</label>
                  <select
                    value={newSubjectMedium}
                    onChange={(e) => setNewSubjectMedium(e.target.value)}
                    className={inputClass}
                  >
                    <option value="English">English</option>
                    <option value="Malayalam">Malayalam</option>
                    <option value="Both">Both</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Subject Icon</label>
                  <select
                    value={newSubjectIcon}
                    onChange={(e) => setNewSubjectIcon(e.target.value)}
                    className={inputClass}
                  >
                    {SUBJECT_ICON_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                  Subject Image URL or Upload
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSubjectImageUrl}
                    onChange={(e) => setNewSubjectImageUrl(e.target.value)}
                    placeholder="https://... or upload icon (optional)"
                    className={inputClass}
                  />
                  <label className="btn-3d inline-flex items-center justify-center px-3 min-h-[42px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer shrink-0">
                    <ImageIcon className="w-4 h-4 text-[#45C8FF]" />
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingSubImg}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingSubImg(true);
                        try {
                          const url = await uploadSingleFileToStorage(file);
                          if (url) setNewSubjectImageUrl(url);
                        } catch (err) {
                          setActionError(err instanceof Error ? err.message : 'Image upload failed');
                        } finally {
                          setUploadingSubImg(false);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <button
                type="button"
                disabled={!newSubjectName.trim()}
                onClick={async () => {
                  if (!newSubjectName.trim()) return;
                  const nextOrder =
                    currSubjects.reduce((max, s) => Math.max(max, s.order || 0), 0) + 1;
                  const newId = makeSafeId(`${currBoard}_c${currClass}_sub`);
                  await saveSubjectRecord(
                    {
                      id: newId,
                      curriculumId: currBoard,
                      academicYear: targetYear,
                      classNumber: currClass,
                      name: newSubjectName.trim(),
                      nameMl: newSubjectNameMl.trim() || undefined,
                      code: newSubjectCode.trim().toUpperCase() || undefined,
                      medium: newSubjectMedium,
                      iconName: newSubjectIcon,
                      imageUrl: newSubjectImageUrl.trim() || undefined,
                      verificationStatus: 'verified',
                      order: nextOrder,
                      isPublic: true,
                    },
                    true
                  );
                  setCurrSubjectId(newId);
                  setNewSubjectName('');
                  setNewSubjectNameMl('');
                  setNewSubjectCode('');
                  setNewSubjectImageUrl('');
                  setSyncMessage('Subject saved permanently to database.');
                }}
                className="btn-3d btn-gradient-primary w-full min-h-[44px] text-xs rounded-xl disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 inline mr-1.5" />
                Add Subject Permanently
              </button>
            </div>

            {/* Subject List (Edit / Reorder / Delete) */}
            <div className="lg:col-span-7 glass-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  Subjects for {currBoard === 'kerala_scert' ? 'Kerala SCERT' : 'CBSE NCERT'} · Class {currClass} ({currSubjects.length})
                </h2>
              </div>

              {editingSubject && (
                <div className="p-4 border-b border-slate-200 dark:border-[#4F8CFF]/25 bg-slate-50/80 dark:bg-[#101526]/90 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#45C8FF]">Editing Subject: {editingSubject.name}</span>
                    <button type="button" onClick={() => setEditingSubject(null)} className="text-xs text-slate-500 hover:text-[#45C8FF] cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={editingSubject.name}
                      onChange={(e) => setEditingSubject({ ...editingSubject, name: e.target.value })}
                      placeholder="Subject Name"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={editingSubject.nameMl || ''}
                      onChange={(e) => setEditingSubject({ ...editingSubject, nameMl: e.target.value })}
                      placeholder="Malayalam Name"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={editingSubject.code || ''}
                      onChange={(e) => setEditingSubject({ ...editingSubject, code: e.target.value })}
                      placeholder="Code"
                      className={inputClass}
                    />
                    <select
                      value={editingSubject.iconName || 'BookOpen'}
                      onChange={(e) => setEditingSubject({ ...editingSubject, iconName: e.target.value })}
                      className={inputClass}
                    >
                      {SUBJECT_ICON_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editingSubject.imageUrl || ''}
                      onChange={(e) => setEditingSubject({ ...editingSubject, imageUrl: e.target.value })}
                      placeholder="Subject Image URL"
                      className={inputClass}
                    />
                    <label className="btn-3d inline-flex items-center justify-center px-3 min-h-[42px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/35 bg-white dark:bg-[#171D30] cursor-pointer shrink-0">
                      <ImageIcon className="w-4 h-4 text-[#45C8FF]" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const url = await uploadSingleFileToStorage(file);
                          if (url) setEditingSubject({ ...editingSubject, imageUrl: url });
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingSubject(null)}
                      className="px-3 min-h-[38px] text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await saveSubjectRecord(editingSubject, false);
                        setEditingSubject(null);
                        setSyncMessage('Subject updated permanently.');
                      }}
                      className="btn-3d btn-gradient-primary px-4 min-h-[38px] text-xs rounded-lg cursor-pointer"
                    >
                      Save Subject Changes
                    </button>
                  </div>
                </div>
              )}

              {currSubjects.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
                  No subjects added for this board and class yet. Use the form on the left to add your real subjects.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                  {currSubjects.map((sub, idx) => {
                    const chCount = chapters.filter((c) => c.subjectId === sub.id).length;
                    const moveSub = async (dir: -1 | 1) => {
                      const swapIdx = idx + dir;
                      if (swapIdx < 0 || swapIdx >= currSubjects.length) return;
                      const reordered = [...currSubjects];
                      const [moved] = reordered.splice(idx, 1);
                      reordered.splice(swapIdx, 0, moved);
                      await reorderSubjects(reordered);
                      setSyncMessage(`Updated subject order for Class ${currClass}.`);
                    };
                    return (
                      <div key={sub.id} className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <SubjectIcon iconName={sub.iconName} imageUrl={sub.imageUrl} alt={sub.name} />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                              {sub.name}
                              {sub.nameMl ? ` (${sub.nameMl})` : ''}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                              Order #{idx + 1} · {chCount} chapters {sub.code ? `· ${sub.code}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void moveSub(-1)}
                            title="Move Up"
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === currSubjects.length - 1}
                            onClick={() => void moveSub(1)}
                            title="Move Down"
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSubject(sub)}
                            title="Edit Subject"
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCurrSubjectId(sub.id);
                              setTab('chapters');
                            }}
                            className="px-2.5 min-h-[36px] text-xs font-medium rounded-lg border border-[#45C8FF]/40 text-sky-700 dark:text-[#45C8FF] cursor-pointer"
                          >
                            Chapters →
                          </button>
                          {confirmDeleteSubId === sub.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteSubjectRecord(sub.id);
                                  setConfirmDeleteSubId(null);
                                  setSyncMessage(`Deleted subject "${sub.name}" and its chapters.`);
                                }}
                                className="px-2.5 min-h-[36px] text-xs font-medium rounded-lg bg-rose-600 text-white cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSubId(null)}
                                className="px-2 min-h-[36px] text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSubId(sub.id)}
                              title="Delete Subject"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: OWNER-MANAGED CHAPTERS */}
      {tab === 'chapters' && (
        <div className="space-y-6">
          {/* Curriculum -> Class -> Subject Bar */}
          <div className="glass-card rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Curriculum</label>
              <select
                value={currBoard}
                onChange={(e) => setCurrBoard(e.target.value as CurriculumId)}
                className={inputClass}
              >
                <option value="kerala_scert">Kerala State (SCERT)</option>
                <option value="cbse_ncert">CBSE (NCERT)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Class (1–10)</label>
              <select
                value={currClass}
                onChange={(e) => setCurrClass(Number(e.target.value))}
                className={inputClass}
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>Class {c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Subject</label>
              <select
                value={currSubjectId}
                onChange={(e) => setCurrSubjectId(e.target.value)}
                className={inputClass}
              >
                {currSubjects.length === 0 ? (
                  <option value="">No subjects added yet</option>
                ) : (
                  currSubjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Action Toolbar & Chapter Statistics */}
          <div className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                  {currSubjects.find((s) => s.id === currSubjectId)?.name || 'Subject'} — Chapters
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/15 text-sky-400 border border-sky-500/30 shrink-0">
                  {currChapters.length} {currChapters.length === 1 ? 'Chapter' : 'Chapters'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                Complete control over chapter numbering, bulk creation, drag-and-drop reordering, and content safety.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setNewChapterNum(nextCalculatedChapterNum);
                  setNewChapterName('');
                  setNewChapterNameMl('');
                  setNewChapterEdition('');
                  setNewChapterSummary('');
                  setNewChapterThumbUrl('');
                  setIsAddChapterModalOpen(true);
                }}
                disabled={!currSubjectId}
                className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold rounded-xl disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Chapter
              </button>

              <button
                type="button"
                onClick={() => {
                  setBulkStartNum(nextCalculatedChapterNum);
                  setIsBulkAddModalOpen(true);
                }}
                disabled={!currSubjectId}
                className="btn-3d flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] text-xs font-medium rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 disabled:opacity-40 cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
                Bulk Add
              </button>

              {currChapters.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRenumberModalOpen(true)}
                  className="btn-3d flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/30 bg-white/70 dark:bg-[#171D30] text-slate-700 dark:text-[#A0A8BC] hover:text-[#F5F7FF] cursor-pointer"
                  title="Renumber all chapters sequentially (1..N)"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  Renumber 1..N
                </button>
              )}
            </div>
          </div>

          {/* Chapters Filter & Search Bar */}
          {currChapters.length > 5 && (
            <div className="glass-card rounded-xl p-3 flex items-center gap-3">
              <input
                type="text"
                value={chapterSearchQuery}
                onChange={(e) => setChapterSearchQuery(e.target.value)}
                placeholder="Search chapters by title or number..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/20 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
              />
              {chapterSearchQuery && (
                <button
                  type="button"
                  onClick={() => setChapterSearchQuery('')}
                  className="text-xs text-slate-400 hover:text-slate-200 shrink-0 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {/* Chapters List */}
          <div className="glass-card rounded-2xl overflow-hidden">
            {currSubjects.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
                Add a subject first in the Subjects tab, then add chapters for it here.
              </div>
            ) : currChapters.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <BookOpen className="w-10 h-10 text-sky-400/60 mx-auto" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  No Chapters Created Yet
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A0A8BC] max-w-md mx-auto">
                  Click &ldquo;Add New Chapter&rdquo; to add Chapter 1, or use &ldquo;Bulk Add&rdquo; to generate chapters 1 through 10 in one click.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewChapterNum(1);
                      setIsAddChapterModalOpen(true);
                    }}
                    className="btn-3d btn-gradient-primary px-4 min-h-[40px] text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    Add Chapter 1
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkStartNum(1);
                      setIsBulkAddModalOpen(true);
                    }}
                    className="btn-3d px-4 min-h-[40px] text-xs font-medium rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-300 cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4 mr-1" />
                    Bulk Generate 10 Chapters
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                {currChapters
                  .filter((ch) => {
                    if (!chapterSearchQuery.trim()) return true;
                    const q = chapterSearchQuery.toLowerCase();
                    return (
                      ch.name.toLowerCase().includes(q) ||
                      (ch.nameMl && ch.nameMl.toLowerCase().includes(q)) ||
                      String(ch.chapterNumber).includes(q)
                    );
                  })
                  .map((ch, idx) => {
                    const chVideos = materials.filter((m) => m.chapterId === ch.id && m.materialType === 'video');
                    const chPdfs = materials.filter((m) => m.chapterId === ch.id && m.materialType !== 'video');
                    const chTests = tests.filter((t) => t.chapterId === ch.id);
                    const totalResources = chVideos.length + chPdfs.length + chTests.length;
                    const isArchived = ch.isPublic === false;

                    const moveCh = async (dir: -1 | 1) => {
                      const swapIdx = idx + dir;
                      if (swapIdx < 0 || swapIdx >= currChapters.length) return;
                      const reordered = [...currChapters];
                      const [moved] = reordered.splice(idx, 1);
                      reordered.splice(swapIdx, 0, moved);
                      await reorderChapters(reordered);
                      setSyncMessage('Updated chapter order.');
                    };

                    const handleMoveToPosition = async (newPos1Based: number) => {
                      const targetIdx = newPos1Based - 1;
                      if (targetIdx === idx || targetIdx < 0 || targetIdx >= currChapters.length) return;
                      const reordered = [...currChapters];
                      const [moved] = reordered.splice(idx, 1);
                      reordered.splice(targetIdx, 0, moved);
                      await reorderChapters(reordered);
                      setSyncMessage(`Moved Chapter ${ch.chapterNumber} to position ${newPos1Based}.`);
                    };

                    return (
                      <div
                        key={ch.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedChapterIndex(idx);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverChapterIndex !== idx) setDragOverChapterIndex(idx);
                        }}
                        onDrop={async (e) => {
                          e.preventDefault();
                          if (draggedChapterIndex === null || draggedChapterIndex === idx) {
                            setDraggedChapterIndex(null);
                            setDragOverChapterIndex(null);
                            return;
                          }
                          const reordered = [...currChapters];
                          const [movedItem] = reordered.splice(draggedChapterIndex, 1);
                          reordered.splice(idx, 0, movedItem);
                          setDraggedChapterIndex(null);
                          setDragOverChapterIndex(null);
                          await reorderChapters(reordered);
                          setSyncMessage('Chapter order updated via drag & drop.');
                        }}
                        className={`p-3.5 sm:p-4 space-y-3 transition-colors ${
                          dragOverChapterIndex === idx
                            ? 'bg-sky-500/15 ring-2 ring-sky-400'
                            : isArchived
                            ? 'bg-slate-900/40 opacity-80'
                            : 'hover:bg-slate-50/40 dark:hover:bg-[#101526]/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          {/* Chapter Identification & Thumbnail */}
                          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                            {/* Drag Handle */}
                            <button
                              type="button"
                              className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-sky-400 p-1 rounded-lg shrink-0"
                              title="Drag to reorder"
                            >
                              <GripVertical className="w-4 h-4" />
                            </button>

                            {/* Chapter Number Badge */}
                            <div className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-400 border border-sky-500/30 text-xs font-bold tabular-nums shrink-0">
                              Ch {ch.chapterNumber}
                            </div>

                            {ch.thumbnailUrl && (
                              <CloudMediaImg
                                src={ch.thumbnailUrl}
                                alt={ch.name}
                                className="w-11 h-11 rounded-lg object-cover border border-[#4F8CFF]/30 shrink-0"
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                                  {ch.name}
                                </span>
                                {ch.nameMl && (
                                  <span className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                                    ({ch.nameMl})
                                  </span>
                                )}
                                {isArchived ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                    <EyeOff className="w-2.5 h-2.5" /> Archived (Hidden from Students)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    Published
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                                <span className="tabular-nums">
                                  {totalResources} connected {totalResources === 1 ? 'item' : 'items'}
                                  {totalResources > 0 && ` (${chVideos.length} videos, ${chPdfs.length} PDFs, ${chTests.length} tests)`}
                                </span>
                                {ch.textbookEdition && (
                                  <span className="text-[11px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#171D30] border border-slate-200 dark:border-[#4F8CFF]/20">
                                    {ch.textbookEdition}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Reordering & Actions */}
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end">
                            {/* Position Selector */}
                            <select
                              value={idx + 1}
                              onChange={(e) => void handleMoveToPosition(Number(e.target.value))}
                              title="Move directly to position"
                              className="px-2 min-h-[34px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF] cursor-pointer"
                            >
                              {currChapters.map((_, pIdx) => (
                                <option key={pIdx} value={pIdx + 1}>Pos {pIdx + 1}</option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => void moveCh(-1)}
                              title="Move Up"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 disabled:opacity-30 hover:border-sky-400 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={idx === currChapters.length - 1}
                              onClick={() => void moveCh(1)}
                              title="Move Down"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 disabled:opacity-30 hover:border-sky-400 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>

                            {/* Archive / Unarchive Quick Toggle */}
                            <button
                              type="button"
                              onClick={async () => {
                                await archiveChapterRecord(ch.id, !isArchived);
                                setSyncMessage(
                                  isArchived
                                    ? `Published Chapter ${ch.chapterNumber}. Now visible to students.`
                                    : `Archived Chapter ${ch.chapterNumber}. Hidden from students.`
                                );
                              }}
                              title={isArchived ? 'Publish Chapter (Make visible to students)' : 'Archive Chapter (Hide from students)'}
                              className={`min-h-[34px] px-2.5 inline-flex items-center gap-1 text-xs font-medium rounded-lg border cursor-pointer ${
                                isArchived
                                  ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
                                  : 'border-slate-300 dark:border-[#4F8CFF]/25 text-slate-700 dark:text-[#A0A8BC] hover:border-amber-400'
                              }`}
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span className="hidden md:inline">{isArchived ? 'Publish' : 'Archive'}</span>
                            </button>

                            {/* Edit Chapter */}
                            <button
                              type="button"
                              onClick={() => setEditingChapter(ch)}
                              title="Edit Chapter Details"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-sky-400 cursor-pointer text-sky-400"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            {/* Content-Safe Delete Button */}
                            <button
                              type="button"
                              onClick={() => {
                                setChapterToDelete(ch);
                                setDeleteResolution('move');
                                const remainingChaps = currChapters.filter((c) => c.id !== ch.id);
                                setTargetMoveChapterId(remainingChaps[0]?.id || '');
                                setDeleteTypedConfirmation('');
                              }}
                              title="Delete Chapter"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Quick Attach Shortcuts to Add Videos, PDFs, or Tests for this Chapter */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-[#4F8CFF]/10">
                          <button
                            type="button"
                            onClick={() => jumpToChapterUpload(ch, 'videos')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-[#45C8FF]/30 text-sky-700 dark:text-[#45C8FF] hover:bg-[#45C8FF]/10 cursor-pointer"
                          >
                            <Video className="w-3 h-3" /> + Add Video
                          </button>
                          <button
                            type="button"
                            onClick={() => jumpToChapterUpload(ch, 'pdfs')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-[#4F8CFF]/30 text-blue-700 dark:text-[#4F8CFF] hover:bg-[#4F8CFF]/10 cursor-pointer"
                          >
                            <FileText className="w-3 h-3" /> + Add PDF / Note / Textbook
                          </button>
                          <button
                            type="button"
                            onClick={() => jumpToChapterUpload(ch, 'tests')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border border-[#E7C84B]/30 text-amber-700 dark:text-[#E7C84B] hover:bg-[#E7C84B]/10 cursor-pointer"
                          >
                            <ClipboardList className="w-3 h-3" /> + Add Test
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* MODAL 1: ADD NEW CHAPTER */}
          {isAddChapterModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
              <div className="glass-card w-full max-w-lg rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400">
                      <Plus className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                        Add New Chapter
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                        {currSubjects.find((s) => s.id === currSubjectId)?.name} · Class {currClass}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddChapterModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Ch. Number *
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={newChapterNum}
                        onChange={(e) => setNewChapterNum(Math.max(1, Number(e.target.value)))}
                        className={inputClass}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Chapter Name *
                      </label>
                      <input
                        type="text"
                        value={newChapterName}
                        onChange={(e) => setNewChapterName(e.target.value)}
                        placeholder="e.g. Real Numbers"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Malayalam Title (optional)
                      </label>
                      <input
                        type="text"
                        value={newChapterNameMl}
                        onChange={(e) => setNewChapterNameMl(e.target.value)}
                        placeholder="e.g. വാസ്തവിക സംഖ്യകൾ"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Textbook Edition
                      </label>
                      <input
                        type="text"
                        value={newChapterEdition}
                        onChange={(e) => setNewChapterEdition(e.target.value)}
                        placeholder="e.g. SCERT 2025 Revised"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                      Summary (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={newChapterSummary}
                      onChange={(e) => setNewChapterSummary(e.target.value)}
                      placeholder="Brief chapter learning summary..."
                      className={textareaClass}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                      Chapter Thumbnail (optional)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newChapterThumbUrl}
                        onChange={(e) => setNewChapterThumbUrl(e.target.value)}
                        placeholder="https://... or upload image"
                        className={inputClass}
                      />
                      <label className="btn-3d inline-flex items-center justify-center px-3 min-h-[42px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer shrink-0">
                        <ImageIcon className="w-4 h-4 text-[#45C8FF]" />
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingChapImg}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingChapImg(true);
                            try {
                              const url = await uploadSingleFileToStorage(file);
                              if (url) setNewChapterThumbUrl(url);
                            } catch (err) {
                              setActionError(err instanceof Error ? err.message : 'Thumbnail upload failed');
                            } finally {
                              setUploadingChapImg(false);
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                  <button
                    type="button"
                    onClick={() => setIsAddChapterModalOpen(false)}
                    className="btn-3d px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!newChapterName.trim()}
                    onClick={async () => {
                      if (!newChapterName.trim() || !currSubjectId) return;
                      const nextOrder = currChapters.reduce((max, c) => Math.max(max, c.order || 0), 0) + 1;
                      const newId = makeSafeId(`${currSubjectId}_ch${newChapterNum}_${Date.now()}`);
                      await saveChapterRecord(
                        {
                          id: newId,
                          curriculumId: currBoard,
                          academicYear: targetYear,
                          classNumber: currClass,
                          subjectId: currSubjectId,
                          chapterNumber: newChapterNum,
                          name: newChapterName.trim(),
                          nameMl: newChapterNameMl.trim() || undefined,
                          textbookEdition: newChapterEdition.trim() || undefined,
                          summary: newChapterSummary.trim() || undefined,
                          thumbnailUrl: newChapterThumbUrl.trim() || undefined,
                          order: nextOrder,
                          verificationStatus: 'verified',
                          isPublic: true,
                        },
                        true
                      );
                      setNewChapterName('');
                      setNewChapterNameMl('');
                      setNewChapterSummary('');
                      setNewChapterThumbUrl('');
                      setIsAddChapterModalOpen(false);
                      setSyncMessage(`Chapter ${newChapterNum} saved permanently.`);
                    }}
                    className="btn-3d btn-gradient-primary px-5 min-h-[42px] text-xs font-semibold rounded-xl disabled:opacity-40 cursor-pointer"
                  >
                    Save Chapter Permanently
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 2: BULK ADD CHAPTERS */}
          {isBulkAddModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
              <div className="glass-card w-full max-w-2xl rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400">
                      <ListPlus className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                        Bulk Add Chapters
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                        Create multiple chapters simultaneously without duplicates.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsBulkAddModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Mode Selector */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#070912]/80 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20">
                  <button
                    type="button"
                    onClick={() => setBulkMode('generate')}
                    className={`flex-1 px-3 min-h-[36px] text-xs font-medium rounded-lg cursor-pointer ${
                      bulkMode === 'generate' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                    }`}
                  >
                    Auto Generate Chapters
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkMode('paste')}
                    className={`flex-1 px-3 min-h-[36px] text-xs font-medium rounded-lg cursor-pointer ${
                      bulkMode === 'paste' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                    }`}
                  >
                    Paste Chapter Titles
                  </button>
                </div>

                {bulkMode === 'generate' ? (
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/50 dark:bg-[#070912]/40">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        How many chapters to create?
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={bulkCount}
                        onChange={(e) => setBulkCount(Math.max(1, Number(e.target.value)))}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Start from Chapter Number:
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={bulkStartNum}
                        onChange={(e) => setBulkStartNum(Math.max(1, Number(e.target.value)))}
                        className={inputClass}
                      />
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {currChapters.length > 0
                          ? `(Chapters 1–${currChapters.length} already exist; defaults to ${nextCalculatedChapterNum})`
                          : 'No chapters exist yet'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-medium text-slate-500 dark:text-[#A0A8BC]">
                        Paste chapter titles (one per line):
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400">Start from:</span>
                        <input
                          type="number"
                          min={1}
                          value={bulkStartNum}
                          onChange={(e) => setBulkStartNum(Math.max(1, Number(e.target.value)))}
                          className="w-16 px-2 py-0.5 text-xs rounded border border-slate-300 dark:border-[#4F8CFF]/30 bg-transparent text-center"
                        />
                      </div>
                    </div>
                    <textarea
                      rows={5}
                      value={bulkPastedText}
                      onChange={(e) => setBulkPastedText(e.target.value)}
                      placeholder={`1. Real Numbers\n2. Polynomials\n3. Pair of Linear Equations\n4. Quadratic Equations`}
                      className={textareaClass}
                    />
                    <div className="text-[11px] text-slate-400">
                      Tip: You can paste with numbers (&ldquo;1. Chapter Name&rdquo;) or plain titles—it will parse automatically.
                    </div>
                  </div>
                )}

                {/* Live Preview & Editable Table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-[#F5F7FF]">
                    <span>Preview Chapters to be Created ({bulkList.length}):</span>
                    <span className="text-slate-400 font-normal">You can edit names below before creating</span>
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                    {bulkList.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400">No chapters to preview</div>
                    ) : (
                      bulkList.map((item, bIdx) => (
                        <div key={bIdx} className="p-2.5 flex items-center gap-2 text-xs">
                          <span className="w-16 font-semibold text-sky-400 shrink-0 tabular-nums">
                            Ch {item.chapterNumber}:
                          </span>
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => {
                              const updated = [...bulkList];
                              updated[bIdx].name = e.target.value;
                              setBulkList(updated);
                            }}
                            className="flex-1 px-2.5 py-1 rounded bg-white/50 dark:bg-[#070912]/60 border border-slate-200 dark:border-[#4F8CFF]/20 text-xs"
                            placeholder="Chapter Name"
                          />
                          <input
                            type="text"
                            value={item.nameMl}
                            onChange={(e) => {
                              const updated = [...bulkList];
                              updated[bIdx].nameMl = e.target.value;
                              setBulkList(updated);
                            }}
                            className="w-32 sm:w-44 px-2.5 py-1 rounded bg-white/50 dark:bg-[#070912]/60 border border-slate-200 dark:border-[#4F8CFF]/20 text-xs"
                            placeholder="Malayalam (optional)"
                          />
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                  <button
                    type="button"
                    onClick={() => setIsBulkAddModalOpen(false)}
                    className="btn-3d px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSavingBulk || bulkList.length === 0}
                    onClick={async () => {
                      if (!currSubjectId || bulkList.length === 0) return;
                      setIsSavingBulk(true);
                      try {
                        const currentMaxOrder = currChapters.reduce((max, c) => Math.max(max, c.order || 0), 0);
                        const toSave = bulkList
                          .filter((it) => it.name.trim())
                          .map((it, idx) => ({
                            id: makeSafeId(`${currSubjectId}_ch${it.chapterNumber}_${Date.now()}_${idx}`),
                            curriculumId: currBoard,
                            academicYear: targetYear,
                            classNumber: currClass,
                            subjectId: currSubjectId,
                            chapterNumber: it.chapterNumber,
                            name: it.name.trim(),
                            nameMl: it.nameMl.trim() || undefined,
                            order: currentMaxOrder + idx + 1,
                            verificationStatus: 'verified' as const,
                            isPublic: true,
                          }));
                        await bulkSaveChapters(toSave);
                        setIsBulkAddModalOpen(false);
                        setBulkPastedText('');
                        setSyncMessage(`Successfully created ${toSave.length} chapters.`);
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Bulk add failed');
                      } finally {
                        setIsSavingBulk(false);
                      }
                    }}
                    className="btn-3d btn-gradient-primary px-5 min-h-[42px] text-xs font-semibold rounded-xl disabled:opacity-40 cursor-pointer"
                  >
                    {isSavingBulk ? 'Saving Chapters...' : `Create All ${bulkList.length} Chapters`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 3: EDIT CHAPTER */}
          {editingChapter && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
              <div className="glass-card w-full max-w-lg rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400">
                      <Edit3 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                        Edit Chapter Details
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                        Changes sync permanently to the database and update attached materials.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingChapter(null)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Chapter No.
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={editingChapter.chapterNumber}
                        onChange={(e) =>
                          setEditingChapter({ ...editingChapter, chapterNumber: Number(e.target.value) })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Chapter Name *
                      </label>
                      <input
                        type="text"
                        value={editingChapter.name}
                        onChange={(e) => setEditingChapter({ ...editingChapter, name: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Malayalam Title
                      </label>
                      <input
                        type="text"
                        value={editingChapter.nameMl || ''}
                        onChange={(e) => setEditingChapter({ ...editingChapter, nameMl: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Textbook Edition
                      </label>
                      <input
                        type="text"
                        value={editingChapter.textbookEdition || ''}
                        onChange={(e) => setEditingChapter({ ...editingChapter, textbookEdition: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                      Summary
                    </label>
                    <textarea
                      rows={2}
                      value={editingChapter.summary || ''}
                      onChange={(e) => setEditingChapter({ ...editingChapter, summary: e.target.value })}
                      className={textareaClass}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                      Thumbnail URL
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingChapter.thumbnailUrl || ''}
                        onChange={(e) => setEditingChapter({ ...editingChapter, thumbnailUrl: e.target.value })}
                        className={inputClass}
                      />
                      <label className="btn-3d inline-flex items-center justify-center px-3 min-h-[42px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer shrink-0">
                        <ImageIcon className="w-4 h-4 text-[#45C8FF]" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const url = await uploadSingleFileToStorage(file);
                            if (url) setEditingChapter({ ...editingChapter, thumbnailUrl: url });
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="pt-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#A0A8BC] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingChapter.isPublic !== false}
                        onChange={(e) =>
                          setEditingChapter({ ...editingChapter, isPublic: e.target.checked })
                        }
                      />
                      <span>Published (Students can view and select this chapter)</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                  <button
                    type="button"
                    onClick={() => setEditingChapter(null)}
                    className="btn-3d px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!editingChapter.name.trim()}
                    onClick={async () => {
                      await saveChapterRecord(editingChapter, false);
                      setEditingChapter(null);
                      setSyncMessage(`Chapter ${editingChapter.chapterNumber} updated permanently.`);
                    }}
                    className="btn-3d btn-gradient-primary px-5 min-h-[42px] text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 4: ADVANCED DELETE & CONTENT SAFETY DIALOG */}
          {chapterToDelete && (() => {
            const chVideos = materials.filter((m) => m.chapterId === chapterToDelete.id && m.materialType === 'video');
            const chPdfs = materials.filter((m) => m.chapterId === chapterToDelete.id && m.materialType !== 'video');
            const chTests = tests.filter((t) => t.chapterId === chapterToDelete.id);
            const hasContent = chVideos.length > 0 || chPdfs.length > 0 || chTests.length > 0;
            const otherChapters = currChapters.filter((c) => c.id !== chapterToDelete.id);

            return (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
                <div className="glass-card w-full max-w-lg rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`p-2 rounded-xl shrink-0 ${hasContent ? 'bg-amber-500/20 text-amber-400' : 'bg-rose-500/20 text-rose-400'}`}>
                        {hasContent ? <AlertOctagon className="w-5 h-5" /> : <Trash2 className="w-5 h-5" />}
                      </div>
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                          {hasContent ? 'Chapter Contains Connected Content' : 'Delete Chapter'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                          Ch {chapterToDelete.chapterNumber}: {chapterToDelete.name}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChapterToDelete(null)}
                      className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {hasContent ? (
                    <div className="space-y-4">
                      {/* Warning Breakdown */}
                      <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300 space-y-1.5">
                        <div className="font-semibold flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>This chapter has connected learning resources:</span>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {chVideos.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 font-medium">
                              {chVideos.length} Video {chVideos.length === 1 ? 'Class' : 'Classes'}
                            </span>
                          )}
                          {chPdfs.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 font-medium">
                              {chPdfs.length} PDF / Study {chPdfs.length === 1 ? 'Note' : 'Notes'}
                            </span>
                          )}
                          {chTests.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 font-medium">
                              {chTests.length} Online {chTests.length === 1 ? 'Test' : 'Tests'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-amber-200/80 pt-1">
                          Learning materials will never be deleted without your explicit consent. Choose how to handle this content:
                        </div>
                      </div>

                      {/* Resolution Choice */}
                      <div className="space-y-2.5">
                        {otherChapters.length > 0 && (
                          <label className={`block p-3 rounded-xl border cursor-pointer transition-colors ${
                            deleteResolution === 'move'
                              ? 'border-sky-500 bg-sky-500/10'
                              : 'border-slate-200 dark:border-[#4F8CFF]/20'
                          }`}>
                            <div className="flex items-start gap-2.5">
                              <input
                                type="radio"
                                name="delResolution"
                                checked={deleteResolution === 'move'}
                                onChange={() => setDeleteResolution('move')}
                                className="mt-1"
                              />
                              <div className="flex-1 text-xs">
                                <div className="font-semibold text-slate-900 dark:text-[#F5F7FF]">
                                  Move content to another chapter (Recommended)
                                </div>
                                <div className="text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                                  Transfers all {chVideos.length + chPdfs.length + chTests.length} resources to another chapter, then deletes this chapter safely.
                                </div>
                                {deleteResolution === 'move' && (
                                  <div className="mt-2">
                                    <select
                                      value={targetMoveChapterId}
                                      onChange={(e) => setTargetMoveChapterId(e.target.value)}
                                      className={inputClass}
                                    >
                                      {otherChapters.map((oc) => (
                                        <option key={oc.id} value={oc.id}>
                                          Move to Ch {oc.chapterNumber}: {oc.name}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>
                            </div>
                          </label>
                        )}

                        <label className={`block p-3 rounded-xl border cursor-pointer transition-colors ${
                          deleteResolution === 'archive'
                            ? 'border-amber-500 bg-amber-500/10'
                            : 'border-slate-200 dark:border-[#4F8CFF]/20'
                        }`}>
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="delResolution"
                              checked={deleteResolution === 'archive'}
                              onChange={() => setDeleteResolution('archive')}
                              className="mt-1"
                            />
                            <div className="flex-1 text-xs">
                              <div className="font-semibold text-slate-900 dark:text-[#F5F7FF]">
                                Archive chapter (Keep content, hide from students)
                              </div>
                              <div className="text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                                Unpublishes the chapter so students cannot see it, but preserves all videos, PDFs, and tests safely in the Owner Panel.
                              </div>
                            </div>
                          </div>
                        </label>

                        <label className={`block p-3 rounded-xl border cursor-pointer transition-colors ${
                          deleteResolution === 'delete_all'
                            ? 'border-rose-500 bg-rose-500/10'
                            : 'border-slate-200 dark:border-[#4F8CFF]/20'
                        }`}>
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="delResolution"
                              checked={deleteResolution === 'delete_all'}
                              onChange={() => setDeleteResolution('delete_all')}
                              className="mt-1"
                            />
                            <div className="flex-1 text-xs">
                              <div className="font-semibold text-rose-500 dark:text-rose-400">
                                Permanently delete chapter AND all attached content
                              </div>
                              <div className="text-slate-500 dark:text-[#A0A8BC] mt-0.5">
                                Warning: Permanently deletes the chapter, {chVideos.length} videos, {chPdfs.length} PDFs, and {chTests.length} tests from cloud storage. This cannot be undone.
                              </div>
                              {deleteResolution === 'delete_all' && (
                                <div className="mt-2 space-y-1">
                                  <label className="text-[11px] text-rose-400 font-medium">
                                    Type <span className="underline font-bold">DELETE</span> to confirm:
                                  </label>
                                  <input
                                    type="text"
                                    value={deleteTypedConfirmation}
                                    onChange={(e) => setDeleteTypedConfirmation(e.target.value)}
                                    placeholder="DELETE"
                                    className="w-full px-2.5 py-1 text-xs rounded border border-rose-500/50 bg-rose-950/30 text-rose-200"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </label>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-600 dark:text-[#A0A8BC] space-y-2">
                      <p>
                        Are you sure you want to delete <span className="font-semibold text-slate-900 dark:text-[#F5F7FF]">Chapter {chapterToDelete.chapterNumber}: {chapterToDelete.name}</span>?
                      </p>
                      <p className="text-[11px] text-slate-400">
                        This chapter has 0 attached videos or PDFs.
                      </p>
                    </div>
                  )}

                  {/* Sequential Renumbering Option */}
                  {currChapters.length > 1 && (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/50 dark:bg-[#070912]/40">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#F5F7FF] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={renumberAfterDelete}
                          onChange={(e) => setRenumberAfterDelete(e.target.checked)}
                        />
                        <span>
                          Automatically renumber remaining chapters sequentially (e.g. if Ch {chapterToDelete.chapterNumber} is deleted, subsequent chapters become {chapterToDelete.chapterNumber}, {chapterToDelete.chapterNumber + 1}...)
                        </span>
                      </label>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                    <button
                      type="button"
                      onClick={() => setChapterToDelete(null)}
                      className="btn-3d px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={
                        isDeletingChapter ||
                        (hasContent && deleteResolution === 'delete_all' && deleteTypedConfirmation !== 'DELETE') ||
                        (hasContent && deleteResolution === 'move' && !targetMoveChapterId)
                      }
                      onClick={async () => {
                        if (!chapterToDelete) return;
                        setIsDeletingChapter(true);
                        try {
                          if (hasContent && deleteResolution === 'archive') {
                            await archiveChapterRecord(chapterToDelete.id, true);
                            setSyncMessage(`Archived Chapter ${chapterToDelete.chapterNumber}. Hidden from students while all videos and PDFs remain safe.`);
                          } else if (hasContent && deleteResolution === 'move') {
                            const targetChap = currChapters.find((c) => c.id === targetMoveChapterId);
                            if (!targetChap) return;
                            const { movedMaterials, movedTests } = await moveChapterContent(chapterToDelete.id, targetChap);
                            await deleteChapterRecord(chapterToDelete.id);
                            setSyncMessage(`Moved ${movedMaterials} resources and ${movedTests} tests to Chapter ${targetChap.chapterNumber}, then deleted chapter.`);
                          } else {
                            await deleteChapterWithAttachedContent(chapterToDelete.id, hasContent && deleteResolution === 'delete_all');
                            setSyncMessage(`Deleted Chapter ${chapterToDelete.chapterNumber}.`);
                          }

                          if (renumberAfterDelete) {
                            const remaining = currChapters.filter((c) => c.id !== chapterToDelete.id);
                            if (remaining.length > 0) {
                              await renumberChaptersSequentially(currSubjectId, remaining, true);
                            }
                          }

                          setChapterToDelete(null);
                        } catch (err) {
                          setActionError(err instanceof Error ? err.message : 'Delete failed');
                        } finally {
                          setIsDeletingChapter(false);
                        }
                      }}
                      className={`btn-3d px-5 min-h-[42px] text-xs font-semibold rounded-xl disabled:opacity-40 cursor-pointer ${
                        hasContent && deleteResolution === 'delete_all'
                          ? 'bg-rose-600 text-white'
                          : 'btn-gradient-primary'
                      }`}
                    >
                      {isDeletingChapter
                        ? 'Processing...'
                        : hasContent && deleteResolution === 'archive'
                        ? 'Confirm Archive'
                        : hasContent && deleteResolution === 'move'
                        ? 'Move Content & Delete'
                        : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* MODAL 5: RENUMBER ALL SEQUENTIALLY */}
          {renumberModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
              <div className="glass-card w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-sky-500/20 text-sky-400">
                      <ArrowUpDown className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                        Renumber Chapters 1 to {currChapters.length}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                        Clean sequential renumbering across the database
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRenumberModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="text-xs text-slate-600 dark:text-[#A0A8BC] space-y-2">
                  <p>
                    This will renumber all <span className="font-semibold text-slate-900 dark:text-[#F5F7FF]">{currChapters.length} chapters</span> in <span className="font-semibold text-slate-900 dark:text-[#F5F7FF]">{currSubjects.find((s) => s.id === currSubjectId)?.name}</span> sequentially from <span className="font-semibold text-sky-400">Chapter 1 to Chapter {currChapters.length}</span> based on their current order.
                  </p>
                  <p className="text-[11px] text-emerald-400">
                    ✓ All attached video classes, PDF notes, and tests will automatically be synchronized with the new chapter numbers.
                  </p>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                  <button
                    type="button"
                    onClick={() => setRenumberModalOpen(false)}
                    className="btn-3d px-4 min-h-[42px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isRenumbering}
                    onClick={async () => {
                      if (!currSubjectId || currChapters.length === 0) return;
                      setIsRenumbering(true);
                      try {
                        await renumberChaptersSequentially(currSubjectId, currChapters, true);
                        setRenumberModalOpen(false);
                        setSyncMessage(`Renumbered all ${currChapters.length} chapters sequentially (1 to ${currChapters.length}).`);
                      } catch (err) {
                        setActionError(err instanceof Error ? err.message : 'Renumbering failed');
                      } finally {
                        setIsRenumbering(false);
                      }
                    }}
                    className="btn-3d btn-gradient-primary px-5 min-h-[42px] text-xs font-semibold rounded-xl disabled:opacity-40 cursor-pointer"
                  >
                    {isRenumbering ? 'Renumbering...' : 'Confirm Renumbering'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: VIDEO MANAGEMENT */}
      {tab === 'videos' && (
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  Video Lessons & YouTube Manager
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                  Upload MP4/WebM videos or link YouTube lessons directly to any Curriculum, Class, Subject, and Chapter.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#070912]/80 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setUploadMode('file')}
                  className={`flex-1 sm:flex-none px-3 min-h-[38px] text-xs font-medium rounded-lg cursor-pointer ${
                    uploadMode === 'file' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                  }`}
                >
                  Upload Video File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadMode('link');
                    setLinkType('video');
                  }}
                  className={`flex-1 sm:flex-none px-3 min-h-[38px] text-xs font-medium rounded-lg cursor-pointer ${
                    uploadMode === 'link' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                  }`}
                >
                  Add YouTube / Video URL
                </button>
              </div>
            </div>

            {renderTargetSelector()}

            {/* GOOGLE DRIVE AUTO-SHARE & CLOUD STREAMING BANNER */}
            <div className="p-3.5 sm:p-4 rounded-xl border border-sky-500/30 bg-sky-500/10 backdrop-blur-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5">
                <div className="p-2 rounded-lg bg-sky-500/20 text-sky-400 shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      Google Drive Auto-Share & 1 GB+ Cloud
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        driveConnected
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          driveConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                        }`}
                      />
                      {driveConnected ? 'Connected & Auto-Sharing' : 'Connect to Auto-Share'}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-[#A0A8BC] mt-0.5">
                    Files uploaded or linked from Google Drive automatically become public ("Anyone with the link") so students never hit Request Access.
                  </p>
                  {driveShareStatus && (
                    <p className="text-[11px] font-medium text-emerald-500 mt-1">{driveShareStatus}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {driveMaterialsList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleAutoShareAllDriveFiles()}
                    disabled={sharingDriveFiles}
                    className="btn-3d px-3 min-h-[38px] text-xs font-medium rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 flex-1 sm:flex-none"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {sharingDriveFiles
                      ? 'Auto-Sharing...'
                      : `Auto-Share All ${driveMaterialsList.length} Drive Files`}
                  </button>
                )}
                {!driveConnected && (
                  <button
                    type="button"
                    onClick={() => void handleConnectGoogleDrive()}
                    disabled={authorizingDrive}
                    className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs rounded-xl cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    {authorizingDrive ? 'Connecting Drive...' : 'Connect Google Drive'}
                  </button>
                )}
              </div>
            </div>

            {/* LIVE RESUMABLE UPLOAD PROGRESS BAR */}
            {driveProgress && (
              <div className="p-4 rounded-xl border border-sky-500/40 bg-sky-950/40 backdrop-blur-md space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="font-semibold text-sky-300 flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Uploading to Google Drive Cloud ({driveProgress.percent}%)...
                  </div>
                  <div className="text-slate-400 tabular-nums">
                    {(driveProgress.bytesUploaded / (1024 * 1024)).toFixed(1)} MB /{' '}
                    {(driveProgress.totalBytes / (1024 * 1024)).toFixed(1)} MB
                  </div>
                </div>
                <div className="w-full bg-slate-800/80 rounded-full h-2.5 overflow-hidden ring-1 ring-sky-500/30">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-400 transition-all duration-200 rounded-full"
                    style={{ width: `${driveProgress.percent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>Speed: {driveProgress.speedMbPerSec} MB/s</span>
                  <span>
                    {driveProgress.remainingSeconds > 0
                      ? `~${driveProgress.remainingSeconds}s remaining`
                      : 'Setting stream permissions...'}
                  </span>
                </div>
              </div>
            )}

            {uploadMode === 'file' ? (
              <label className="block border-2 border-dashed border-slate-300 dark:border-[#4F8CFF]/35 rounded-xl p-6 sm:p-8 text-center hover:border-[#45C8FF] transition-colors cursor-pointer bg-slate-50/40 dark:bg-[#070912]/50">
                <Video className="w-8 h-8 text-sky-600 dark:text-[#45C8FF] mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF]">
                  {uploadingFiles
                    ? driveProgress
                      ? `Uploading to Google Drive (${driveProgress.percent}%)...`
                      : `Uploading (${uploadProgress ?? 0}%)...`
                    : 'Choose 1 Video or Bulk Select Multiple Videos (up to 20 MP4, MKV, MOV, WebM)'}
                </div>
                <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-1">
                  Pick a single lecture or bulk-select multiple videos at once — sorted &amp; queued sequentially for continuous playback.
                </div>
                <input
                  type="file"
                  multiple
                  accept="video/*"
                  disabled={uploadingFiles}
                  onChange={(e) => void handleFileSelection(e.target.files, 'video')}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#070912]/80 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 max-w-md">
                  <button
                    type="button"
                    onClick={() => setLinkEntryMode('single')}
                    className={`flex-1 px-3 min-h-[34px] text-xs font-medium rounded-lg cursor-pointer ${
                      linkEntryMode === 'single' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                    }`}
                  >
                    Single Video Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkEntryMode('bulk')}
                    className={`flex-1 px-3 min-h-[34px] text-xs font-medium rounded-lg cursor-pointer ${
                      linkEntryMode === 'bulk' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                    }`}
                  >
                    Bulk Add Video Links
                  </button>
                </div>

                {linkEntryMode === 'single' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        YouTube URL or Google Drive Video Link *
                      </label>
                      <input
                        type="url"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://www.youtube.com/... or https://drive.google.com/file/d/..."
                        className={inputClass}
                      />
                      <p className="text-[11px] text-slate-500 dark:text-[#A0A8BC] mt-1">
                        Paste any YouTube lesson URL or Google Drive shared file link. Both stream smoothly with full controls.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Lesson Title *</label>
                      <input
                        type="text"
                        value={linkTitle}
                        onChange={(e) => setLinkTitle(e.target.value)}
                        placeholder="e.g. Introduction to Polynomials Part 1"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Duration (minutes)</label>
                      <input
                        type="number"
                        min={1}
                        value={linkDurationMin}
                        onChange={(e) => setLinkDurationMin(Number(e.target.value))}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Thumbnail URL (optional)</label>
                      <input
                        type="url"
                        value={linkThumbUrl}
                        onChange={(e) => setLinkThumbUrl(e.target.value)}
                        placeholder="https://..."
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Description</label>
                      <textarea
                        rows={2}
                        value={linkDescription}
                        onChange={(e) => setLinkDescription(e.target.value)}
                        className={textareaClass}
                      />
                    </div>
                    <div className="md:col-span-2 flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveExternalLink(false, 'video')}
                        className="btn-3d flex-1 sm:flex-none px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer"
                      >
                        Save Video Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveExternalLink(true, 'video')}
                        className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs rounded-xl cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Publish Video Lesson
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                          Auto Title Prefix (if URL-only)
                        </label>
                        <input
                          type="text"
                          value={bulkLinkTitlePrefix}
                          onChange={(e) => setBulkLinkTitlePrefix(e.target.value)}
                          placeholder="e.g. Part or Lesson"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                          Start Numbering From
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={bulkLinkStartNum}
                          onChange={(e) => setBulkLinkStartNum(Math.max(1, Number(e.target.value)))}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                          Default Duration (min)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={linkDurationMin}
                          onChange={(e) => setLinkDurationMin(Math.max(1, Number(e.target.value)))}
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Paste Video Links (one per line — URL or &ldquo;Title | URL&rdquo;)
                      </label>
                      <textarea
                        rows={5}
                        value={bulkLinksText}
                        onChange={(e) => setBulkLinksText(e.target.value)}
                        placeholder={`Part 1: Introduction | https://www.youtube.com/watch?v=...\nPart 2: Examples | https://www.youtube.com/watch?v=...\nhttps://drive.google.com/file/d/.../view`}
                        className={textareaClass}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/60 dark:bg-[#070912]/50 text-xs">
                      <span className="font-medium text-slate-600 dark:text-[#A0A8BC]">Bulk Chapter Mapping:</span>
                      <button
                        type="button"
                        onClick={() => setBulkChapterAssignMode('sequential_chapters')}
                        className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                          bulkChapterAssignMode === 'sequential_chapters'
                            ? 'btn-gradient-primary'
                            : 'text-slate-600 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        1st → Ch 1, 2nd → Ch 2, 3rd → Ch 3...
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkChapterAssignMode('same_chapter')}
                        className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                          bulkChapterAssignMode === 'same_chapter'
                            ? 'btn-gradient-primary'
                            : 'text-slate-600 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        All into Selected Chapter
                      </button>
                    </div>

                    {bulkLinkPreview.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-[#F5F7FF]">
                          Preview Queue ({bulkLinkPreview.length} videos ·{' '}
                          {bulkChapterAssignMode === 'sequential_chapters'
                            ? 'Each item goes into its own next chapter'
                            : 'All into selected chapter'}
                          )
                        </div>
                        <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                          {bulkLinkPreview.map((row, rIdx) => {
                            const chPlan = previewChapterTargetForIndex(
                              rIdx,
                              targetSubjectId,
                              targetChapterId,
                              bulkChapterAssignMode
                            );
                            return (
                              <div key={row.id} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs">
                                <span className="px-2 py-1 rounded-md bg-sky-500/15 text-[#45C8FF] font-semibold shrink-0 tabular-nums">
                                  Ch {chPlan.chapterNumber}
                                  {chPlan.isNew ? ' (New)' : ''}
                                </span>
                                <input
                                  type="text"
                                  value={row.title}
                                  onChange={(e) =>
                                    setBulkLinkPreview((prev) =>
                                      prev.map((it) =>
                                        it.id === row.id ? { ...it, title: e.target.value } : it
                                      )
                                    )
                                  }
                                  className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-white/70 dark:bg-[#070912]/60 border border-slate-200 dark:border-[#4F8CFF]/20 text-xs"
                                  placeholder="Lesson Title"
                                />
                                <span className="text-[11px] text-slate-500 dark:text-[#A0A8BC] truncate max-w-[180px]">
                                  {row.url}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBulkLinkPreview((prev) => prev.filter((it) => it.id !== row.id))
                                  }
                                  className="text-rose-500 hover:text-rose-400 px-1.5 cursor-pointer"
                                  aria-label="Remove row"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {bulkLinkPreview.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingBulkLinks}
                          onClick={() => void handleSaveBulkLinks(false, true)}
                          className="btn-3d flex-1 sm:flex-none px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer disabled:opacity-40"
                        >
                          {savingBulkLinks ? 'Saving...' : `Save All Drafts (${bulkLinkPreview.length})`}
                        </button>
                        <button
                          type="button"
                          disabled={savingBulkLinks}
                          onClick={() => void handleSaveBulkLinks(true, true)}
                          className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs rounded-xl cursor-pointer disabled:opacity-40"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                          {savingBulkLinks ? 'Publishing...' : `Publish All ${bulkLinkPreview.length} Videos`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {uploadError && (
              <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-200 flex items-start justify-between gap-2">
                <span>{uploadError}</span>
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  className="text-rose-500 hover:text-rose-400 p-0.5 cursor-pointer shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {pendingSyncCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-sky-400/40 bg-sky-500/10 text-sky-200">
                <div className="flex items-center gap-2.5 text-xs">
                  <HardDrive className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    <strong>{pendingSyncCount} item(s)</strong> saved locally. Automatically syncs with Firebase Cloud.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTriggerCloudSync()}
                  disabled={syncingCloud}
                  className="btn-3d px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-500 hover:bg-sky-400 text-white cursor-pointer disabled:opacity-50"
                >
                  {syncingCloud ? 'Syncing...' : '⚡ Sync to Cloud Now'}
                </button>
              </div>
            )}
          </div>

          {renderPendingCards(true)}
          {renderMaterialManager(
            videoMaterials,
            false,
            'No video lessons uploaded yet. Upload a video file or add a YouTube link above.'
          )}
        </div>
      )}

      {/* TAB 7: PDF & STUDY MATERIALS MANAGEMENT */}
      {tab === 'pdfs' && (
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
                  PDF Notes, Textbooks & Study Materials Manager
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#A0A8BC]">
                  Upload PDF notes, textbooks, worksheets, question papers, revision notes, or assignments — single or bulk.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#070912]/80 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setUploadMode('file')}
                  className={`flex-1 sm:flex-none px-3 min-h-[38px] text-xs font-medium rounded-lg cursor-pointer ${
                    uploadMode === 'file' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                  }`}
                >
                  Bulk / Single File Upload
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadMode('link');
                    if (linkType === 'video') setLinkType('pdf_note');
                  }}
                  className={`flex-1 sm:flex-none px-3 min-h-[38px] text-xs font-medium rounded-lg cursor-pointer ${
                    uploadMode === 'link' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                  }`}
                >
                  External PDF / Document Link
                </button>
              </div>
            </div>

            {renderTargetSelector()}

            {/* GOOGLE DRIVE AUTO-SHARE BANNER IN PDF TAB */}
            <div className="p-3.5 sm:p-4 rounded-xl border border-sky-500/30 bg-sky-500/10 backdrop-blur-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5">
                <div className="p-2 rounded-lg bg-sky-500/20 text-sky-400 shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      Google Drive Auto-Share for PDFs
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        driveConnected
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          driveConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                        }`}
                      />
                      {driveConnected ? 'Connected & Auto-Sharing' : 'Connect to Auto-Share'}
                    </span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-[#A0A8BC] mt-0.5">
                    PDFs uploaded or linked from Google Drive automatically become public so every student opens them immediately without Request Access.
                  </p>
                  {driveShareStatus && (
                    <p className="text-[11px] font-medium text-emerald-500 mt-1">{driveShareStatus}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {driveMaterialsList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleAutoShareAllDriveFiles()}
                    disabled={sharingDriveFiles}
                    className="btn-3d px-3 min-h-[38px] text-xs font-medium rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 flex-1 sm:flex-none"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {sharingDriveFiles
                      ? 'Auto-Sharing...'
                      : `Auto-Share All ${driveMaterialsList.length} Drive Files`}
                  </button>
                )}
                {!driveConnected && (
                  <button
                    type="button"
                    onClick={() => void handleConnectGoogleDrive()}
                    disabled={authorizingDrive}
                    className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[38px] text-xs rounded-xl cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    {authorizingDrive ? 'Connecting Drive...' : 'Connect Google Drive'}
                  </button>
                )}
              </div>
            </div>

            {uploadMode === 'file' ? (
              <label className="block border-2 border-dashed border-slate-300 dark:border-[#4F8CFF]/35 rounded-xl p-6 sm:p-8 text-center hover:border-[#45C8FF] transition-colors cursor-pointer bg-slate-50/40 dark:bg-[#070912]/50">
                <FolderUp className="w-8 h-8 text-sky-600 dark:text-[#45C8FF] mx-auto mb-2" />
                <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF]">
                  {uploadingFiles
                    ? `Uploading permanently to Cloud Database (${uploadProgress ?? 0}%)...`
                    : 'Choose 1 PDF or Bulk Select up to 20 PDFs, Textbooks, Worksheets & Notes'}
                </div>
                <div className="text-xs text-slate-500 dark:text-[#A0A8BC] mt-1">
                  Up to 10 MB stored directly in database; larger PDFs automatically upload via connected Google Drive (up to your Drive quota)
                </div>
                <input
                  type="file"
                  multiple
                  disabled={uploadingFiles}
                  onChange={(e) => void handleFileSelection(e.target.files, 'pdf')}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#070912]/80 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 max-w-md">
                  <button
                    type="button"
                    onClick={() => setLinkEntryMode('single')}
                    className={`flex-1 px-3 min-h-[34px] text-xs font-medium rounded-lg cursor-pointer ${
                      linkEntryMode === 'single' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                    }`}
                  >
                    Single PDF Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkEntryMode('bulk')}
                    className={`flex-1 px-3 min-h-[34px] text-xs font-medium rounded-lg cursor-pointer ${
                      linkEntryMode === 'bulk' ? 'btn-gradient-primary' : 'text-slate-600 dark:text-[#A0A8BC]'
                    }`}
                  >
                    Bulk Add PDF Links
                  </button>
                </div>

                {linkEntryMode === 'single' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Document / PDF URL *</label>
                      <input
                        type="url"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://..."
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Material Title *</label>
                      <input
                        type="text"
                        value={linkTitle}
                        onChange={(e) => setLinkTitle(e.target.value)}
                        placeholder="e.g. Chapter 1 Revision Notes"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Material Type</label>
                      <select
                        value={linkType === 'video' ? 'pdf_note' : linkType}
                        onChange={(e) => setLinkType(e.target.value as MaterialType)}
                        className={inputClass}
                      >
                        {PDF_MATERIAL_TYPES.map((mt) => (
                          <option key={mt} value={mt}>{MATERIAL_TYPE_LABELS[mt].en}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#A0A8BC] min-h-[42px]">
                        <input
                          type="checkbox"
                          checked={linkAllowDownload}
                          onChange={(e) => setLinkAllowDownload(e.target.checked)}
                        />
                        Allow Student Download
                      </label>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Description</label>
                      <textarea
                        rows={2}
                        value={linkDescription}
                        onChange={(e) => setLinkDescription(e.target.value)}
                        className={textareaClass}
                      />
                    </div>
                    <div className="md:col-span-2 flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveExternalLink(false)}
                        className="btn-3d flex-1 sm:flex-none px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer"
                      >
                        Save Material Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveExternalLink(true)}
                        className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs rounded-xl cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Publish Material
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                          Default Material Type
                        </label>
                        <select
                          value={linkType === 'video' ? 'pdf_note' : linkType}
                          onChange={(e) => setLinkType(e.target.value as MaterialType)}
                          className={inputClass}
                        >
                          {PDF_MATERIAL_TYPES.map((mt) => (
                            <option key={mt} value={mt}>{MATERIAL_TYPE_LABELS[mt].en}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                          Auto Title Prefix (if URL-only)
                        </label>
                        <input
                          type="text"
                          value={bulkLinkTitlePrefix}
                          onChange={(e) => setBulkLinkTitlePrefix(e.target.value)}
                          placeholder="e.g. Notes or Worksheet"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                          Start Numbering From
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={bulkLinkStartNum}
                          onChange={(e) => setBulkLinkStartNum(Math.max(1, Number(e.target.value)))}
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">
                        Paste PDF / Document Links (one per line — URL or &ldquo;Title | URL&rdquo;)
                      </label>
                      <textarea
                        rows={5}
                        value={bulkLinksText}
                        onChange={(e) => setBulkLinksText(e.target.value)}
                        placeholder={`Chapter 1 Notes | https://drive.google.com/file/d/.../view\nWorksheet 1 | https://example.com/worksheet1.pdf\nhttps://example.com/question-paper.pdf`}
                        className={textareaClass}
                      />
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#A0A8BC]">
                      <input
                        type="checkbox"
                        checked={linkAllowDownload}
                        onChange={(e) => setLinkAllowDownload(e.target.checked)}
                      />
                      Allow Student Download for all items
                    </label>

                    <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/60 dark:bg-[#070912]/50 text-xs">
                      <span className="font-medium text-slate-600 dark:text-[#A0A8BC]">Bulk Chapter Mapping:</span>
                      <button
                        type="button"
                        onClick={() => setBulkChapterAssignMode('sequential_chapters')}
                        className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                          bulkChapterAssignMode === 'sequential_chapters'
                            ? 'btn-gradient-primary'
                            : 'text-slate-600 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        1st → Ch 1, 2nd → Ch 2, 3rd → Ch 3...
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkChapterAssignMode('same_chapter')}
                        className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                          bulkChapterAssignMode === 'same_chapter'
                            ? 'btn-gradient-primary'
                            : 'text-slate-600 dark:text-[#A0A8BC] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        All into Selected Chapter
                      </button>
                    </div>

                    {bulkLinkPreview.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-[#F5F7FF]">
                          Preview Queue ({bulkLinkPreview.length} documents ·{' '}
                          {bulkChapterAssignMode === 'sequential_chapters'
                            ? 'Each item goes into its own next chapter'
                            : 'All into selected chapter'}
                          )
                        </div>
                        <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                          {bulkLinkPreview.map((row, rIdx) => {
                            const chPlan = previewChapterTargetForIndex(
                              rIdx,
                              targetSubjectId,
                              targetChapterId,
                              bulkChapterAssignMode
                            );
                            return (
                              <div key={row.id} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs">
                                <span className="px-2 py-1 rounded-md bg-sky-500/15 text-[#45C8FF] font-semibold shrink-0 tabular-nums">
                                  Ch {chPlan.chapterNumber}
                                  {chPlan.isNew ? ' (New)' : ''}
                                </span>
                                <input
                                  type="text"
                                  value={row.title}
                                  onChange={(e) =>
                                    setBulkLinkPreview((prev) =>
                                      prev.map((it) =>
                                        it.id === row.id ? { ...it, title: e.target.value } : it
                                      )
                                    )
                                  }
                                  className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-white/70 dark:bg-[#070912]/60 border border-slate-200 dark:border-[#4F8CFF]/20 text-xs"
                                  placeholder="Document Title"
                                />
                                <select
                                  value={row.materialType}
                                  onChange={(e) =>
                                    setBulkLinkPreview((prev) =>
                                      prev.map((it) =>
                                        it.id === row.id
                                          ? { ...it, materialType: e.target.value as MaterialType }
                                          : it
                                      )
                                    )
                                  }
                                  className="px-2 py-1.5 rounded bg-white/70 dark:bg-[#070912]/60 border border-slate-200 dark:border-[#4F8CFF]/20 text-xs"
                                >
                                  {PDF_MATERIAL_TYPES.map((mt) => (
                                    <option key={mt} value={mt}>{MATERIAL_TYPE_LABELS[mt].en}</option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBulkLinkPreview((prev) => prev.filter((it) => it.id !== row.id))
                                  }
                                  className="text-rose-500 hover:text-rose-400 px-1.5 cursor-pointer"
                                  aria-label="Remove row"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {bulkLinkPreview.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={savingBulkLinks}
                          onClick={() => void handleSaveBulkLinks(false, false)}
                          className="btn-3d flex-1 sm:flex-none px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer disabled:opacity-40"
                        >
                          {savingBulkLinks ? 'Saving...' : `Save All Drafts (${bulkLinkPreview.length})`}
                        </button>
                        <button
                          type="button"
                          disabled={savingBulkLinks}
                          onClick={() => void handleSaveBulkLinks(true, false)}
                          className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs rounded-xl cursor-pointer disabled:opacity-40"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                          {savingBulkLinks ? 'Publishing...' : `Publish All ${bulkLinkPreview.length} Materials`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {uploadError && (
              <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-200 flex items-start justify-between gap-2">
                <span>{uploadError}</span>
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  className="text-rose-500 hover:text-rose-400 p-0.5 cursor-pointer shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {pendingSyncCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-sky-400/40 bg-sky-500/10 text-sky-200">
                <div className="flex items-center gap-2.5 text-xs">
                  <HardDrive className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    <strong>{pendingSyncCount} item(s)</strong> saved locally. Automatically syncs with Firebase Cloud.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTriggerCloudSync()}
                  disabled={syncingCloud}
                  className="btn-3d px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-500 hover:bg-sky-400 text-white cursor-pointer disabled:opacity-50"
                >
                  {syncingCloud ? 'Syncing...' : '⚡ Sync to Cloud Now'}
                </button>
              </div>
            )}
          </div>

          {renderPendingCards(false)}
          {renderMaterialManager(
            studyMaterials,
            true,
            'No PDFs, textbooks, worksheets, or notes uploaded yet.'
          )}
        </div>
      )}

      {/* TAB 8: ONLINE TESTS BUILDER & MANAGER */}
      {tab === 'tests' && (
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
              Create Online Test
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <select
                value={testCurriculum}
                onChange={(e) => setTestCurriculum(e.target.value as CurriculumId)}
                className={inputClass}
              >
                <option value="kerala_scert">Kerala State (SCERT)</option>
                <option value="cbse_ncert">CBSE (NCERT)</option>
              </select>
              <select
                value={testClass}
                onChange={(e) => setTestClass(Number(e.target.value))}
                className={inputClass}
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>Class {c}</option>
                ))}
              </select>
              <select
                value={testSubjectId}
                onChange={(e) => setTestSubjectId(e.target.value)}
                className={inputClass}
              >
                {testSubjects.length === 0 ? (
                  <option value="">No subjects added yet</option>
                ) : (
                  testSubjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))
                )}
              </select>
              <select
                value={testChapterId}
                onChange={(e) => setTestChapterId(e.target.value)}
                className={inputClass}
              >
                <option value="">Full Subject / Unit</option>
                {testChapters.map((c) => (
                  <option key={c.id} value={c.id}>Ch {c.chapterNumber}: {c.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={testTitle}
                onChange={(e) => setTestTitle(e.target.value)}
                placeholder="Test Title"
                className={`sm:col-span-2 ${inputClass}`}
              />
              <select
                value={testCategory}
                onChange={(e) => setTestCategory(e.target.value as TestCategory)}
                className={inputClass}
              >
                {Object.entries(TEST_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v.en}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={testDurationMin}
                  onChange={(e) => setTestDurationMin(Number(e.target.value))}
                  placeholder="Min"
                  className={inputClass}
                />
                <input
                  type="number"
                  min={0}
                  value={testPassMarks}
                  onChange={(e) => setTestPassMarks(Number(e.target.value))}
                  placeholder="Pass"
                  className={inputClass}
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={testDesc}
              onChange={(e) => setTestDesc(e.target.value)}
              placeholder="Instructions or test description..."
              className={textareaClass}
            />

            {/* Questions */}
            <div className="space-y-4">
              {testQuestionsDraft.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-[#4F8CFF]/20 bg-slate-50/50 dark:bg-[#070912]/60 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#45C8FF]">Question {idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={q.questionType}
                        onChange={(e) =>
                          setTestQuestionsDraft((prev) =>
                            prev.map((item) =>
                              item.id === q.id ? { ...item, questionType: e.target.value as QuestionType } : item
                            )
                          )
                        }
                        className="px-2.5 min-h-[38px] text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] text-slate-900 dark:text-[#F5F7FF]"
                      >
                        <option value="mcq">MCQ</option>
                        <option value="true_false">True / False</option>
                        <option value="fill_blank">Fill in the Blanks</option>
                        <option value="match">Match the Following</option>
                        <option value="short_answer">Short Answer</option>
                        <option value="long_answer">Long Answer</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={q.marks}
                        onChange={(e) =>
                          setTestQuestionsDraft((prev) =>
                            prev.map((item) =>
                              item.id === q.id ? { ...item, marks: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-16 px-2 min-h-[38px] text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] text-slate-900 dark:text-[#F5F7FF]"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={q.prompt}
                    onChange={(e) =>
                      setTestQuestionsDraft((prev) =>
                        prev.map((item) => (item.id === q.id ? { ...item, prompt: e.target.value } : item))
                      )
                    }
                    placeholder="Question prompt..."
                    className={inputClass}
                  />

                  {q.questionType === 'mcq' && (
                    <input
                      type="text"
                      value={q.optionsText}
                      onChange={(e) =>
                        setTestQuestionsDraft((prev) =>
                          prev.map((item) =>
                            item.id === q.id ? { ...item, optionsText: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Comma-separated options"
                      className={inputClass}
                    />
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={q.correctAnswer}
                      onChange={(e) =>
                        setTestQuestionsDraft((prev) =>
                          prev.map((item) =>
                            item.id === q.id ? { ...item, correctAnswer: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Correct Answer / Keywords"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={q.explanation}
                      onChange={(e) =>
                        setTestQuestionsDraft((prev) =>
                          prev.map((item) =>
                            item.id === q.id ? { ...item, explanation: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Answer Explanation"
                      className={inputClass}
                    />
                  </div>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setTestQuestionsDraft((prev) => [
                      ...prev,
                      {
                        id: makeSafeId('q'),
                        questionType: 'mcq',
                        prompt: '',
                        optionsText: 'Option A, Option B, Option C, Option D',
                        correctAnswer: 'Option A',
                        explanation: '',
                        marks: 1,
                      },
                    ])
                  }
                  className="btn-3d inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer w-full sm:w-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Question
                </button>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={savingTest}
                    onClick={() => void handleSaveTest(false)}
                    className="btn-3d flex-1 sm:flex-none px-4 min-h-[44px] text-xs font-medium rounded-xl border border-slate-300 dark:border-[#4F8CFF]/35 bg-white/70 dark:bg-[#171D30] cursor-pointer"
                  >
                    Save Test Draft
                  </button>
                  <button
                    type="button"
                    disabled={savingTest}
                    onClick={() => void handleSaveTest(true)}
                    className="btn-3d btn-gradient-primary flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs rounded-xl cursor-pointer"
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                    Publish Test
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Existing Tests List/Table */}
          <div className="glass-card rounded-2xl overflow-hidden">
            {tests.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
                No tests created yet. Build an online test above.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                  {tests.map((test: Test) => (
                    <div key={test.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">{test.title}</div>
                          <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums mt-0.5">
                            {TEST_CATEGORY_LABELS[test.category].en} · Class {test.classNumber}
                          </div>
                        </div>
                        <span className="text-xs font-medium capitalize text-[#45C8FF] shrink-0">{test.status}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleTestPublish(test)}
                          className="flex-1 min-h-[40px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 cursor-pointer"
                        >
                          {test.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteTestRecord(test.id)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 dark:border-[#4F8CFF]/20 text-xs text-slate-500 dark:text-[#A0A8BC]">
                      <tr>
                        <th className="text-left px-4 py-3 font-medium">Test Title</th>
                        <th className="text-left px-4 py-3 font-medium">Category</th>
                        <th className="text-left px-4 py-3 font-medium">Class</th>
                        <th className="text-left px-4 py-3 font-medium">Status</th>
                        <th className="text-right px-4 py-3 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                      {tests.map((test: Test) => (
                        <tr key={test.id}>
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-[#F5F7FF]">{test.title}</td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-[#A0A8BC]">
                            {TEST_CATEGORY_LABELS[test.category].en}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">Class {test.classNumber}</td>
                          <td className="px-4 py-3 text-xs capitalize text-[#45C8FF]">{test.status}</td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => void toggleTestPublish(test)}
                              className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:border-[#45C8FF] cursor-pointer"
                            >
                              {test.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteTestRecord(test.id)}
                              className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
