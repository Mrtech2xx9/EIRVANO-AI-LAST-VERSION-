import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isQuotaExhausted,
  isQuotaExhaustedError,
  markQuotaExhausted,
  OperationType,
  OWNER_EMAIL,
} from './firebase';
import { deleteCloudFileRecord, extractCloudFileId } from './cloudFileStorage';
import {
  AcademicYear,
  Chapter,
  ClassLevel,
  CompletedChapter,
  Curriculum,
  CurriculumId,
  LanguageCode,
  Material,
  SiteSettings,
  StudentProgress,
  Subject,
  Test,
  TestAttempt,
  TestQuestion,
  UploadHistoryLog,
  UserProfile,
} from '../types';
import {
  DEFAULT_SITE_SETTINGS,
  SEED_ACADEMIC_YEARS,
  SEED_CLASSES,
  SEED_CURRICULA,
} from '../data/curriculumSeed';
import {
  BUNDLED_CHAPTERS,
  BUNDLED_MATERIALS,
  BUNDLED_SUBJECTS,
} from '../data/bundledCurriculumData';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

// -------------------------------------------------------------
// LOCAL STORAGE REPOSITORY & OFFLINE / QUOTA-SAFE SYNC ENGINE
// -------------------------------------------------------------
const LOCAL_MATERIALS_KEY = 'eirvano_local_materials';
const LOCAL_CHAPTERS_KEY = 'eirvano_local_chapters';
const LOCAL_SUBJECTS_KEY = 'eirvano_local_subjects';
const PENDING_SYNC_QUEUE_KEY = 'eirvano_pending_cloud_sync_queue';
const DELETED_ENTITIES_KEY = 'eirvano_deleted_entities_v1';
const REMOTE_CACHE_PREFIX = 'eirvano_remote_cache_v1_';

function readRemoteCache<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(`${REMOTE_CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeRemoteCache<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(`${REMOTE_CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export function getTestQuestionsOfflineCache(testId: string): TestQuestion[] {
  return readRemoteCache<TestQuestion[]>(`test_questions_${testId}`, []);
}

export function saveTestQuestionsOfflineCache(testId: string, items: TestQuestion[]): void {
  writeRemoteCache(`test_questions_${testId}`, items);
}

export type EntityCategory = 'material' | 'chapter' | 'subject';

export interface PendingSyncItem {
  id: string;
  entityType: 'material' | 'chapter' | 'subject';
  action: 'save' | 'delete';
  data?: Record<string, unknown>;
  timestamp: number;
}

function readDeletedEntitiesMap(): Record<EntityCategory, string[]> {
  const empty: Record<EntityCategory, string[]> = { material: [], chapter: [], subject: [] };
  try {
    if (typeof window === 'undefined') return empty;
    const raw = window.localStorage.getItem(DELETED_ENTITIES_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Record<EntityCategory, string[]>>;
    return {
      material: Array.isArray(parsed.material) ? parsed.material : [],
      chapter: Array.isArray(parsed.chapter) ? parsed.chapter : [],
      subject: Array.isArray(parsed.subject) ? parsed.subject : [],
    };
  } catch {
    return empty;
  }
}

export function getDeletedEntityIds(type: EntityCategory): Set<string> {
  return new Set(readDeletedEntitiesMap()[type]);
}

export function markEntityDeleted(type: EntityCategory, id: string): void {
  try {
    if (typeof window === 'undefined' || !id) return;
    const map = readDeletedEntitiesMap();
    if (!map[type].includes(id)) {
      map[type].push(id);
      window.localStorage.setItem(DELETED_ENTITIES_KEY, JSON.stringify(map));
    }
    notifyLocalDataChanged(type === 'material' ? 'materials' : type === 'chapter' ? 'chapters' : 'subjects');
  } catch {
    // ignore
  }
}

export function unmarkEntityDeleted(type: EntityCategory, id: string): void {
  try {
    if (typeof window === 'undefined' || !id) return;
    const map = readDeletedEntitiesMap();
    if (map[type].includes(id)) {
      map[type] = map[type].filter((item) => item !== id);
      window.localStorage.setItem(DELETED_ENTITIES_KEY, JSON.stringify(map));
      notifyLocalDataChanged(type === 'material' ? 'materials' : type === 'chapter' ? 'chapters' : 'subjects');
    }
  } catch {
    // ignore
  }
}

export function notifyLocalDataChanged(type: 'materials' | 'chapters' | 'subjects' | 'all' = 'all'): void {
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('eirvano_local_data_changed', { detail: { type } }));
    }
  } catch {
    // ignore
  }
}

export function getLocalMaterials(): Material[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(LOCAL_MATERIALS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function setLocalMaterials(items: Material[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LOCAL_MATERIALS_KEY, JSON.stringify(items));
    notifyLocalDataChanged('materials');
  } catch {
    // ignore
  }
}

export function upsertLocalMaterial(material: Material): void {
  const current = getLocalMaterials();
  const idx = current.findIndex((m) => m.id === material.id);
  if (idx >= 0) {
    current[idx] = { ...current[idx], ...material };
  } else {
    current.unshift(material);
  }
  setLocalMaterials(current);
}

export function removeLocalMaterial(materialId: string): void {
  const current = getLocalMaterials().filter((m) => m.id !== materialId);
  setLocalMaterials(current);
}

export function getLocalChapters(): Chapter[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(LOCAL_CHAPTERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function setLocalChapters(items: Chapter[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LOCAL_CHAPTERS_KEY, JSON.stringify(items));
    notifyLocalDataChanged('chapters');
  } catch {
    // ignore
  }
}

export function upsertLocalChapter(chapter: Chapter): void {
  const current = getLocalChapters();
  const idx = current.findIndex((c) => c.id === chapter.id);
  if (idx >= 0) {
    current[idx] = { ...current[idx], ...chapter };
  } else {
    current.push(chapter);
  }
  setLocalChapters(current);
}

export function removeLocalChapter(chapterId: string): void {
  const current = getLocalChapters().filter((c) => c.id !== chapterId);
  setLocalChapters(current);
}

export function getLocalSubjects(): Subject[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(LOCAL_SUBJECTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function setLocalSubjects(items: Subject[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LOCAL_SUBJECTS_KEY, JSON.stringify(items));
    notifyLocalDataChanged('subjects');
  } catch {
    // ignore
  }
}

export function upsertLocalSubject(subject: Subject): void {
  const current = getLocalSubjects();
  const idx = current.findIndex((s) => s.id === subject.id);
  if (idx >= 0) {
    current[idx] = { ...current[idx], ...subject };
  } else {
    current.push(subject);
  }
  setLocalSubjects(current);
}

export function removeLocalSubject(subjectId: string): void {
  const current = getLocalSubjects().filter((s) => s.id !== subjectId);
  setLocalSubjects(current);
}

export function getPendingSyncQueue(): PendingSyncItem[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(PENDING_SYNC_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function savePendingSyncQueue(queue: PendingSyncItem[]): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PENDING_SYNC_QUEUE_KEY, JSON.stringify(queue));
    notifyLocalDataChanged('all');
  } catch {
    // ignore
  }
}

export function addToPendingSyncQueue(item: Omit<PendingSyncItem, 'timestamp'>): void {
  const queue = getPendingSyncQueue();
  const existingIdx = queue.findIndex((q) => q.id === item.id && q.entityType === item.entityType);
  const entry: PendingSyncItem = { ...item, timestamp: Date.now() };
  if (existingIdx >= 0) {
    queue[existingIdx] = entry;
  } else {
    queue.push(entry);
  }
  savePendingSyncQueue(queue);
}

export function removeFromPendingSyncQueue(id: string): void {
  const queue = getPendingSyncQueue().filter((q) => q.id !== id);
  savePendingSyncQueue(queue);
}

export function isItemPendingSync(id: string): boolean {
  return getPendingSyncQueue().some((q) => q.id === id);
}

export async function syncPendingQueueToFirestore(): Promise<{
  syncedCount: number;
  remainingCount: number;
  message?: string;
}> {
  if (isQuotaExhausted()) {
    const queue = getPendingSyncQueue();
    return {
      syncedCount: 0,
      remainingCount: queue.length,
      message: 'Quota is currently active on Google Cloud. Your changes are safely stored in Local Storage and will auto-sync when quota resets at Pacific Midnight (1:30 PM IST).',
    };
  }

  const queue = getPendingSyncQueue();
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0 };
  }

  let syncedCount = 0;
  const remainingQueue: PendingSyncItem[] = [];

  for (const item of queue) {
    try {
      if (item.entityType === 'material') {
        if (item.action === 'save' && item.data) {
          const m = item.data as unknown as Material;
          const cleanPayload: Record<string, unknown> = {
            id: m.id,
            curriculumId: m.curriculumId,
            academicYear: (m.academicYear || '').slice(0, 32),
            classNumber: m.classNumber,
            subjectId: m.subjectId,
            chapterId: m.chapterId,
            title: m.title.slice(0, 200),
            materialType: m.materialType,
            sourceType: m.sourceType,
            fileUrl: m.fileUrl.slice(0, 1000),
            allowDownload: Boolean(m.allowDownload),
            status: m.status,
            ownerId: m.ownerId,
            updatedAt: serverTimestamp(),
          };
          if (typeof m.chapterNumber === 'number') cleanPayload.chapterNumber = m.chapterNumber;
          if (m.chapterName) cleanPayload.chapterName = m.chapterName.slice(0, 200);
          if (m.description) cleanPayload.description = m.description.slice(0, 4000);
          if (m.storageFileId) cleanPayload.storageFileId = m.storageFileId.slice(0, 160);
          if (m.fileName) cleanPayload.fileName = m.fileName.slice(0, 260);
          if (m.mimeType) cleanPayload.mimeType = m.mimeType.slice(0, 120);
          if (typeof m.fileSizeBytes === 'number') cleanPayload.fileSizeBytes = m.fileSizeBytes;
          if (m.thumbnailUrl) cleanPayload.thumbnailUrl = m.thumbnailUrl.slice(0, 1000);
          if (typeof m.durationSeconds === 'number') cleanPayload.durationSeconds = m.durationSeconds;
          if (typeof m.aiDetected === 'boolean') cleanPayload.aiDetected = m.aiDetected;
          if (m.aiConfidenceNote) cleanPayload.aiConfidenceNote = m.aiConfidenceNote.slice(0, 400);

          await setDoc(doc(db, 'materials', m.id), cleanPayload, { merge: true });
          syncedCount += 1;
        } else if (item.action === 'delete') {
          await deleteDoc(doc(db, 'materials', item.id));
          syncedCount += 1;
        }
      } else if (item.entityType === 'chapter') {
        if (item.action === 'save' && item.data) {
          const c = item.data as unknown as Chapter;
          const payload: Record<string, unknown> = {
            id: c.id,
            curriculumId: c.curriculumId,
            academicYear: c.academicYear,
            classNumber: c.classNumber,
            subjectId: c.subjectId,
            chapterNumber: c.chapterNumber,
            name: c.name.slice(0, 200),
            order: c.order,
            verificationStatus: c.verificationStatus,
            isPublic: c.isPublic ?? true,
            updatedAt: serverTimestamp(),
          };
          if (c.nameMl) payload.nameMl = c.nameMl.slice(0, 240);
          if (c.textbookEdition) payload.textbookEdition = c.textbookEdition.slice(0, 80);
          if (c.thumbnailUrl) payload.thumbnailUrl = c.thumbnailUrl.slice(0, 1000);
          if (c.summary) payload.summary = c.summary.slice(0, 2000);

          await setDoc(doc(db, 'chapters', c.id), payload, { merge: true });
          syncedCount += 1;
        } else if (item.action === 'delete') {
          await deleteDoc(doc(db, 'chapters', item.id));
          syncedCount += 1;
        }
      } else if (item.entityType === 'subject') {
        if (item.action === 'save' && item.data) {
          const s = item.data as unknown as Subject;
          const payload: Record<string, unknown> = {
            id: s.id,
            curriculumId: s.curriculumId,
            academicYear: s.academicYear,
            classNumber: s.classNumber,
            name: s.name.slice(0, 120),
            verificationStatus: s.verificationStatus,
            order: s.order,
            isPublic: true,
          };
          if (s.nameMl !== undefined) payload.nameMl = s.nameMl.slice(0, 160);
          if (s.code !== undefined) payload.code = s.code.slice(0, 32);
          if (s.medium !== undefined) payload.medium = s.medium.slice(0, 32);
          if (s.imageUrl !== undefined) payload.imageUrl = s.imageUrl.slice(0, 1000);
          if (s.iconName !== undefined) payload.iconName = s.iconName.slice(0, 60);

          await setDoc(doc(db, 'subjects', s.id), payload, { merge: true });
          syncedCount += 1;
        } else if (item.action === 'delete') {
          await deleteDoc(doc(db, 'subjects', item.id));
          syncedCount += 1;
        }
      }
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        markQuotaExhausted();
        remainingQueue.push(item);
        break;
      } else {
        remainingQueue.push(item);
      }
    }
  }

  savePendingSyncQueue(remainingQueue);
  notifyLocalDataChanged('all');

  return {
    syncedCount,
    remainingCount: remainingQueue.length,
    message: syncedCount > 0 ? `Successfully synced ${syncedCount} item(s) to Firebase Cloud!` : undefined,
  };
}

export async function syncUserOnSignIn(params: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}): Promise<UserProfile> {
  const isOwnerUser = params.emailVerified && params.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
  const localProf: UserProfile = {
    uid: params.uid,
    displayName: params.displayName || 'Student',
    role: isOwnerUser ? 'owner' : 'student',
    preferredCurriculum: 'kerala_scert',
    preferredClass: 10,
    language: 'en',
  };

  if (isQuotaExhausted()) {
    return localProf;
  }

  const profileRef = doc(db, 'users', params.uid);

  try {
    const existingSnap = await getDoc(profileRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data() as UserProfile;
      return {
        ...localProf,
        ...data,
        role: isOwnerUser ? 'owner' : (data.role || 'student'),
      };
    }

    // Document does not exist yet. Create default profile if quota permits:
    await setDoc(profileRef, {
      uid: params.uid,
      displayName: (params.displayName || 'Student').slice(0, 120),
      role: isOwnerUser ? 'owner' : 'student',
      preferredCurriculum: 'kerala_scert',
      preferredClass: 10,
      language: 'en',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return localProf;
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      console.warn('Firestore daily write quota reached; signed in with local profile.');
      return localProf;
    }
    console.warn('Profile sign-in fallback:', error);
    return localProf;
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'preferredCurriculum' | 'preferredClass' | 'language'>>
): Promise<void> {
  if (isQuotaExhausted()) return;
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Seeds ONLY preloaded Curricula, Academic Years, and all 20 Class levels (Classes 1–10 for Kerala & CBSE),
 * plus default SiteSettings if absent. Never creates fake chapter names or overwrites Owner subjects/chapters.
 */
export async function seedCurriculumToFirestoreIfNeeded(): Promise<{ seededCount: number }> {
  if (isQuotaExhausted()) return { seededCount: 0 };
  try {
    const existingClasses = await getDocs(
      query(collection(db, 'classes'), where('isPublic', '==', true))
    );
    if (existingClasses.size >= 20) {
      // Ensure siteSettings/public exists
      const siteSnap = await getDoc(doc(db, 'siteSettings', 'public'));
      if (!siteSnap.exists()) {
        await setDoc(doc(db, 'siteSettings', 'public'), {
          ...DEFAULT_SITE_SETTINGS,
          updatedAt: serverTimestamp(),
        });
        return { seededCount: 1 };
      }
      return { seededCount: 0 };
    }

    let count = 0;
    const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

    for (const c of SEED_CURRICULA) {
      ops.push({
        ref: doc(db, 'curricula', c.id),
        data: { ...c, updatedAt: serverTimestamp() },
      });
    }
    for (const y of SEED_ACADEMIC_YEARS) {
      ops.push({
        ref: doc(db, 'academicYears', y.id),
        data: { ...y, createdAt: serverTimestamp() },
      });
    }
    for (const cl of SEED_CLASSES) {
      ops.push({
        ref: doc(db, 'classes', cl.id),
        data: { ...cl, createdAt: serverTimestamp() },
      });
    }

    const siteSnap = await getDoc(doc(db, 'siteSettings', 'public'));
    if (!siteSnap.exists()) {
      ops.push({
        ref: doc(db, 'siteSettings', 'public'),
        data: { ...DEFAULT_SITE_SETTINGS, updatedAt: serverTimestamp() },
      });
    }

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = ops.slice(i, i + 400);
      for (const item of chunk) {
        batch.set(item.ref, item.data, { merge: true });
        count += 1;
      }
      await batch.commit();
    }
    return { seededCount: count };
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      console.warn('Firestore daily write quota reached; using local seed fallback.');
      return { seededCount: 0 };
    }
    handleFirestoreError(error, OperationType.WRITE, 'curricula/seed');
  }
}

/**
 * Removes any legacy placeholder chapters created by earlier auto-seeding
 * (where id ends with '_ch1_verify' and verificationStatus is 'owner_verification_needed').
 */
export async function cleanupPlaceholderChapters(): Promise<number> {
  if (isQuotaExhausted()) return 0;
  try {
    const snap = await getDocs(
      query(collection(db, 'chapters'), where('verificationStatus', '==', 'owner_verification_needed'))
    );
    const toDelete = snap.docs.filter(
      (d) => d.id.endsWith('_ch1_verify') || String(d.data()?.name || '').includes('Pending Owner Verification')
    );
    if (toDelete.length === 0) return 0;

    for (let i = 0; i < toDelete.length; i += 400) {
      const batch = writeBatch(db);
      toDelete.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    return toDelete.length;
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return 0;
    }
    handleFirestoreError(error, OperationType.DELETE, 'chapters/cleanup');
  }
}

export function subscribeSiteSettings(
  onData: (settings: SiteSettings) => void
): Unsubscribe {
  const cached = readRemoteCache<SiteSettings | null>('site_settings', null);
  if (cached) {
    onData(cached);
  }
  const ref = doc(db, 'siteSettings', 'public');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as SiteSettings;
        if (
          !data.customAiUrl ||
          !data.customAiUrl.trim() ||
          data.customAiUrl.includes('mrtech2xx9.github.io')
        ) {
          data.customAiUrl = 'https://mr-tech-ai-1.ai.studio/';
        }
        if (!data.logoUrl || !data.logoUrl.trim()) {
          data.logoUrl = DEFAULT_SITE_SETTINGS.logoUrl;
        }
        const resolved = { ...data, id: snap.id };
        writeRemoteCache('site_settings', resolved);
        onData(resolved);
      } else {
        onData(cached || DEFAULT_SITE_SETTINGS);
      }
    },
    () => {
      onData(cached || DEFAULT_SITE_SETTINGS);
    }
  );
}

export async function saveSiteSettingsRecord(
  settings: Omit<SiteSettings, 'id' | 'updatedAt' | 'isPublic'>
): Promise<void> {
  if (isQuotaExhausted()) {
    console.warn('Firestore daily write quota reached; site settings not updated in cloud.');
    return;
  }
  const path = 'siteSettings/public';
  try {
    const payload: Record<string, unknown> = {
      id: 'public',
      siteName: (settings.siteName || 'Smart Study Hub').trim().slice(0, 80) || 'Smart Study Hub',
      isPublic: true,
      updatedAt: serverTimestamp(),
    };
    if (settings.logoUrl !== undefined) {
      payload.logoUrl = settings.logoUrl.trim().slice(0, 1000);
    }
    if (settings.tagline !== undefined) {
      payload.tagline = settings.tagline.trim().slice(0, 200);
    }
    if ((settings as SiteSettings).customAiUrl !== undefined && (settings as SiteSettings).customAiUrl !== null) {
      payload.customAiUrl = ((settings as SiteSettings).customAiUrl || '').trim().slice(0, 1000);
    }
    await setDoc(doc(db, 'siteSettings', 'public'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribePublicCollection<T extends { id: string }>(
  collectionName: string,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  let remoteItems: T[] = readRemoteCache<T[]>(`col_${collectionName}`, []);
  let remoteLoaded = remoteItems.length > 0;

  const emitMerged = () => {
    if (collectionName === 'subjects') {
      const map = new Map<string, T>();
      if (!remoteLoaded || remoteItems.length === 0) {
        BUNDLED_SUBJECTS.forEach((s) => map.set(s.id, s as unknown as T));
      } else {
        const populatedClassKeys = new Set(
          remoteItems.map((item) => {
            const sub = item as unknown as Subject;
            return `${sub.curriculumId}_${sub.classNumber}`;
          })
        );
        BUNDLED_SUBJECTS.forEach((s) => {
          if (!populatedClassKeys.has(`${s.curriculumId}_${s.classNumber}`)) {
            map.set(s.id, s as unknown as T);
          }
        });
      }
      remoteItems.forEach((s) => map.set(s.id, s));
      const local = getLocalSubjects() as unknown as T[];
      local.forEach((s) => map.set(s.id, s));
      const queue = getPendingSyncQueue();
      const deletedIds = getDeletedEntityIds('subject');
      queue
        .filter((q) => q.entityType === 'subject' && q.action === 'delete')
        .forEach((q) => deletedIds.add(q.id));
      deletedIds.forEach((id) => map.delete(id));
      onData(Array.from(map.values()));
      return;
    }
    onData(remoteItems);
  };

  emitMerged();

  const handleLocal = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (collectionName === 'subjects' && (!detail || detail.type === 'subjects' || detail.type === 'all')) {
      emitMerged();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('eirvano_local_data_changed', handleLocal);
  }

  const q = query(collection(db, collectionName), where('isPublic', '==', true));
  const unsub = onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
      if (!snap.metadata.fromCache || !snap.empty) {
        remoteItems = docs;
        remoteLoaded = true;
        writeRemoteCache(`col_${collectionName}`, docs);
      }
      emitMerged();
    },
    (error) => {
      if (isQuotaExhaustedError(error)) {
        markQuotaExhausted();
      }
      if (onError) onError(error);
      emitMerged();
    }
  );

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('eirvano_local_data_changed', handleLocal);
    }
    unsub();
  };
}

export function subscribeMaterials(
  isOwner: boolean,
  onData: (items: Material[]) => void
): Unsubscribe {
  let remoteItems: Material[] = readRemoteCache<Material[]>('materials', []);
  let remoteLoaded = remoteItems.length > 0;

  const emitMerged = () => {
    const map = new Map<string, Material>();
    if (!remoteLoaded || remoteItems.length === 0) {
      BUNDLED_MATERIALS.forEach((m) => map.set(m.id, m));
    } else {
      const populatedSubjects = new Set(remoteItems.map((m) => m.subjectId));
      BUNDLED_MATERIALS.forEach((m) => {
        if (!populatedSubjects.has(m.subjectId)) {
          map.set(m.id, m);
        }
      });
    }
    remoteItems.forEach((m) => map.set(m.id, m));
    const local = getLocalMaterials();
    local.forEach((m) => map.set(m.id, m));

    const queue = getPendingSyncQueue();
    const deletedIds = getDeletedEntityIds('material');
    queue
      .filter((q) => q.entityType === 'material' && q.action === 'delete')
      .forEach((q) => deletedIds.add(q.id));
    deletedIds.forEach((id) => map.delete(id));

    let list = Array.from(map.values());
    if (!isOwner) {
      list = list.filter((m) => m.status === 'published');
    }
    onData(list);
  };

  emitMerged();

  const handleLocal = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (!detail || detail.type === 'materials' || detail.type === 'all') {
      emitMerged();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('eirvano_local_data_changed', handleLocal);
  }

  const q = isOwner
    ? collection(db, 'materials')
    : query(collection(db, 'materials'), where('status', '==', 'published'));

  const unsub = onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => ({ ...(d.data() as Material), id: d.id }));
      if (!snap.metadata.fromCache || !snap.empty) {
        remoteItems = docs;
        remoteLoaded = true;
        writeRemoteCache('materials', docs);
      }
      emitMerged();
    },
    (error) => {
      if (isQuotaExhaustedError(error)) {
        markQuotaExhausted();
      }
      emitMerged();
    }
  );

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('eirvano_local_data_changed', handleLocal);
    }
    unsub();
  };
}

export function subscribeTests(
  isOwner: boolean,
  onData: (items: Test[]) => void
): Unsubscribe {
  const cached = readRemoteCache<Test[]>('tests', []);
  if (cached.length > 0) {
    onData(isOwner ? cached : cached.filter((t) => t.status === 'published'));
  }

  const q = isOwner
    ? collection(db, 'tests')
    : query(collection(db, 'tests'), where('status', '==', 'published'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as Test), id: d.id }));
      if (!snap.metadata.fromCache || !snap.empty) {
        writeRemoteCache('tests', items);
        onData(items);
      } else if (cached.length === 0) {
        onData(items);
      }
    },
    (error) => {
      if (isQuotaExhaustedError(error)) {
        markQuotaExhausted();
        return;
      }
      if (cached.length > 0) {
        onData(isOwner ? cached : cached.filter((t) => t.status === 'published'));
      }
    }
  );
}

export function subscribeChapters(
  isOwner: boolean,
  onData: (items: Chapter[]) => void
): Unsubscribe {
  let remoteItems: Chapter[] = readRemoteCache<Chapter[]>('chapters', []);
  let remoteLoaded = remoteItems.length > 0;

  const emitMerged = () => {
    const map = new Map<string, Chapter>();
    if (!remoteLoaded || remoteItems.length === 0) {
      BUNDLED_CHAPTERS.forEach((c) => map.set(c.id, c));
    } else {
      const populatedSubjects = new Set(remoteItems.map((c) => c.subjectId));
      BUNDLED_CHAPTERS.forEach((c) => {
        if (!populatedSubjects.has(c.subjectId)) {
          map.set(c.id, c);
        }
      });
    }
    remoteItems.forEach((c) => map.set(c.id, c));
    const local = getLocalChapters();
    local.forEach((c) => map.set(c.id, c));

    const queue = getPendingSyncQueue();
    const deletedIds = getDeletedEntityIds('chapter');
    queue
      .filter((q) => q.entityType === 'chapter' && q.action === 'delete')
      .forEach((q) => deletedIds.add(q.id));
    deletedIds.forEach((id) => map.delete(id));

    let list = Array.from(map.values());
    if (!isOwner) {
      list = list.filter((c) => c.isPublic !== false);
    }
    onData(list);
  };

  emitMerged();

  const handleLocal = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (!detail || detail.type === 'chapters' || detail.type === 'all') {
      emitMerged();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('eirvano_local_data_changed', handleLocal);
  }

  const q = isOwner
    ? collection(db, 'chapters')
    : query(collection(db, 'chapters'), where('isPublic', '==', true));

  const unsub = onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => ({ ...(d.data() as Chapter), id: d.id }));
      if (!snap.metadata.fromCache || !snap.empty) {
        remoteItems = docs;
        remoteLoaded = true;
        writeRemoteCache('chapters', docs);
      }
      emitMerged();
    },
    (error) => {
      if (isQuotaExhaustedError(error)) {
        markQuotaExhausted();
      }
      emitMerged();
    }
  );

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('eirvano_local_data_changed', handleLocal);
    }
    unsub();
  };
}

export function subscribeTestQuestions(
  testId: string,
  isOwner: boolean,
  onData: (items: TestQuestion[]) => void
): Unsubscribe {
  const cached = getTestQuestionsOfflineCache(testId);
  if (cached.length > 0) {
    const list = isOwner ? cached : cached.filter((item) => item.status === 'published');
    onData([...list].sort((a, b) => a.order - b.order));
  }

  const q = isOwner
    ? query(collection(db, 'testQuestions'), where('testId', '==', testId))
    : query(
        collection(db, 'testQuestions'),
        where('testId', '==', testId),
        where('status', '==', 'published')
      );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as TestQuestion), id: d.id }));
      items.sort((a, b) => a.order - b.order);
      if (!snap.metadata.fromCache || items.length > 0) {
        saveTestQuestionsOfflineCache(testId, items);
        onData(items);
      } else if (cached.length === 0) {
        onData(items);
      }
    },
    () => {
      if (cached.length > 0) {
        const list = isOwner ? cached : cached.filter((item) => item.status === 'published');
        onData([...list].sort((a, b) => a.order - b.order));
      }
    }
  );
}

export function subscribeUploadHistory(onData: (items: UploadHistoryLog[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'uploadHistory'),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as UploadHistoryLog), id: d.id })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'uploadHistory');
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export function subscribeStudentProgress(
  uid: string,
  onData: (items: StudentProgress[]) => void
): Unsubscribe {
  try {
    const raw = window.localStorage.getItem(`eirvano_progress_${uid}`);
    if (raw) {
      onData(Object.values(JSON.parse(raw)));
    }
  } catch {
    // ignore
  }

  return onSnapshot(
    collection(db, 'users', uid, 'progress'),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as StudentProgress);
      try {
        const map: Record<string, StudentProgress> = {};
        items.forEach((it) => { map[it.materialId] = it; });
        window.localStorage.setItem(`eirvano_progress_${uid}`, JSON.stringify(map));
      } catch {
        // ignore
      }
      onData(items);
    },
    (error) => {
      if (isQuotaExhaustedError(error)) {
        markQuotaExhausted();
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/progress`);
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export function subscribeCompletedChapters(
  uid: string,
  onData: (items: CompletedChapter[]) => void
): Unsubscribe {
  try {
    const raw = window.localStorage.getItem(`eirvano_completed_${uid}`);
    if (raw) {
      onData(Object.values(JSON.parse(raw)));
    }
  } catch {
    // ignore
  }

  return onSnapshot(
    collection(db, 'users', uid, 'completedChapters'),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as CompletedChapter);
      try {
        const map: Record<string, CompletedChapter> = {};
        items.forEach((it) => { map[it.chapterId] = it; });
        window.localStorage.setItem(`eirvano_completed_${uid}`, JSON.stringify(map));
      } catch {
        // ignore
      }
      onData(items);
    },
    (error) => {
      if (isQuotaExhaustedError(error)) {
        markQuotaExhausted();
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/completedChapters`);
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export function subscribeTestAttempts(
  uid: string,
  onData: (items: TestAttempt[]) => void
): Unsubscribe {
  try {
    const raw = window.localStorage.getItem(`eirvano_attempts_${uid}`);
    if (raw) {
      onData(JSON.parse(raw) as TestAttempt[]);
    }
  } catch {
    // ignore
  }

  return onSnapshot(
    collection(db, 'users', uid, 'testAttempts'),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as TestAttempt), id: d.id }));
      if (!snap.metadata.fromCache || items.length > 0) {
        try {
          window.localStorage.setItem(`eirvano_attempts_${uid}`, JSON.stringify(items.slice(0, 100)));
        } catch {
          // ignore
        }
        onData(items);
      }
    },
    (error) => {
      if (isQuotaExhaustedError(error)) {
        markQuotaExhausted();
      }
    }
  );
}

export async function logUploadAction(entry: Omit<UploadHistoryLog, 'id' | 'createdAt'>): Promise<void> {
  if (isQuotaExhausted() || !auth.currentUser) return;
  const id = makeSafeId('log');
  try {
    await setDoc(doc(db, 'uploadHistory', id), {
      ...entry,
      ownerId: auth.currentUser.uid,
      id,
      materialId: String(entry.materialId || '').slice(0, 120),
      title: String(entry.title || 'Untitled').slice(0, 200),
      materialType: String(entry.materialType || 'pdf_note').slice(0, 40),
      fileSizeBytes: Math.min(1073741824, Math.max(0, Math.round(Number(entry.fileSizeBytes) || 0))),
      status: String(entry.status || 'deleted').slice(0, 32),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      console.warn('Firestore daily write quota reached; skipping upload history log.');
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `uploadHistory/${id}`);
  }
}

export async function saveMaterial(
  material: Omit<Material, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actionType: UploadHistoryLog['action'] = isNew ? 'upload' : 'edit'
): Promise<void> {
  const path = `materials/${material.id}`;
  const nowIso = new Date().toISOString();
  const materialObj: Material = {
    ...material,
    createdAt: (material as Material).createdAt || nowIso,
    updatedAt: nowIso,
  };

  // 1. ALWAYS persist to local storage immediately & unmark deleted
  unmarkEntityDeleted('material', material.id);
  upsertLocalMaterial(materialObj);

  // 2. If quota is currently exhausted, queue for automatic sync upon reset and return
  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: material.id,
      entityType: 'material',
      action: 'save',
      data: materialObj as unknown as Record<string, unknown>,
    });
    console.warn(`Firestore daily write quota reached. Material "${material.title}" saved locally and queued for cloud sync.`);
    return;
  }

  try {
    const cleanPayload: Record<string, unknown> = {
      id: material.id,
      curriculumId: material.curriculumId,
      academicYear: material.academicYear.slice(0, 32),
      classNumber: material.classNumber,
      subjectId: material.subjectId,
      chapterId: material.chapterId,
      title: material.title.slice(0, 200),
      materialType: material.materialType,
      sourceType: material.sourceType,
      fileUrl: material.fileUrl.slice(0, 1000),
      allowDownload: Boolean(material.allowDownload),
      status: material.status,
      ownerId: material.ownerId,
      updatedAt: serverTimestamp(),
    };

    if (typeof material.chapterNumber === 'number') cleanPayload.chapterNumber = material.chapterNumber;
    if (material.chapterName) cleanPayload.chapterName = material.chapterName.slice(0, 200);
    if (material.description) cleanPayload.description = material.description.slice(0, 4000);
    if (material.storageFileId) cleanPayload.storageFileId = material.storageFileId.slice(0, 160);
    if (material.fileName) cleanPayload.fileName = material.fileName.slice(0, 260);
    if (material.mimeType) cleanPayload.mimeType = material.mimeType.slice(0, 120);
    if (typeof material.fileSizeBytes === 'number') cleanPayload.fileSizeBytes = material.fileSizeBytes;
    if (material.thumbnailUrl) cleanPayload.thumbnailUrl = material.thumbnailUrl.slice(0, 1000);
    if (typeof material.durationSeconds === 'number') cleanPayload.durationSeconds = material.durationSeconds;
    if (typeof material.aiDetected === 'boolean') cleanPayload.aiDetected = material.aiDetected;
    if (material.aiConfidenceNote) cleanPayload.aiConfidenceNote = material.aiConfidenceNote.slice(0, 400);

    if (isNew) {
      await setDoc(doc(db, 'materials', material.id), {
        ...cleanPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'materials', material.id), cleanPayload);
    }

    // Success in cloud: remove from pending queue
    removeFromPendingSyncQueue(material.id);

    await logUploadAction({
      ownerId: material.ownerId,
      action: actionType,
      materialId: material.id,
      title: material.title,
      materialType: material.materialType,
      fileSizeBytes: material.fileSizeBytes || 0,
      status: material.status,
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: material.id,
        entityType: 'material',
        action: 'save',
        data: materialObj as unknown as Record<string, unknown>,
      });
      return;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function toggleMaterialPublish(material: Material): Promise<void> {
  const nextStatus = material.status === 'published' ? 'draft' : 'published';
  const updated: Material = { ...material, status: nextStatus, updatedAt: new Date().toISOString() };
  upsertLocalMaterial(updated);

  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: material.id,
      entityType: 'material',
      action: 'save',
      data: updated as unknown as Record<string, unknown>,
    });
    console.warn('Firestore daily write quota reached. Publish toggle saved locally and queued for cloud sync.');
    return;
  }
  const path = `materials/${material.id}`;
  try {
    await updateDoc(doc(db, 'materials', material.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    removeFromPendingSyncQueue(material.id);
    await logUploadAction({
      ownerId: auth.currentUser?.uid || material.ownerId,
      action: nextStatus === 'published' ? 'publish' : 'unpublish',
      materialId: material.id,
      title: material.title,
      materialType: material.materialType,
      fileSizeBytes: material.fileSizeBytes || 0,
      status: nextStatus,
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: material.id,
        entityType: 'material',
        action: 'save',
        data: updated as unknown as Record<string, unknown>,
      });
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaterialRecord(material: Material): Promise<void> {
  markEntityDeleted('material', material.id);
  removeLocalMaterial(material.id);

  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: material.id,
      entityType: 'material',
      action: 'delete',
    });
    console.warn('Firestore daily write quota reached. Deletion queued for cloud sync.');
    return;
  }
  const path = `materials/${material.id}`;
  try {
    await deleteDoc(doc(db, 'materials', material.id));
    removeFromPendingSyncQueue(material.id);

    const cloudFileId =
      extractCloudFileId(material.fileUrl) ||
      (material.storageFileId?.startsWith('cf_') ? material.storageFileId : null);
    if (cloudFileId) {
      await deleteCloudFileRecord(cloudFileId).catch(() => {});
    } else if (material.storageFileId && auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        await fetch(`/api/storage/files/${encodeURIComponent(material.storageFileId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      } catch {
        // Non-blocking storage cleanup
      }
    }

    await logUploadAction({
      ownerId: auth.currentUser?.uid || material.ownerId,
      action: 'delete',
      materialId: material.id,
      title: material.title,
      materialType: material.materialType,
      fileSizeBytes: Math.max(0, Math.round(Number(material.fileSizeBytes) || 0)),
      status: 'deleted',
    }).catch((logErr) => {
      console.warn('Material deleted, but delete log skipped:', logErr);
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: material.id,
        entityType: 'material',
        action: 'delete',
      });
      return;
    }
    unmarkEntityDeleted('material', material.id);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteMaterialsBulk(
  targets: Material[]
): Promise<{ deletedCount: number; errors: string[] }> {
  let deletedCount = 0;
  const errors: string[] = [];
  for (const mat of targets) {
    try {
      await deleteMaterialRecord(mat);
      deletedCount += 1;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed to delete "${mat.title}"`);
    }
  }
  return { deletedCount, errors };
}

export async function saveSubjectRecord(subject: Omit<Subject, 'createdAt'>, isNew: boolean): Promise<void> {
  const subjectObj: Subject = {
    ...subject,
    createdAt: (subject as Subject).createdAt || new Date().toISOString(),
  };
  unmarkEntityDeleted('subject', subject.id);
  upsertLocalSubject(subjectObj);

  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: subject.id,
      entityType: 'subject',
      action: 'save',
      data: subjectObj as unknown as Record<string, unknown>,
    });
    console.warn(`Firestore daily write quota reached. Subject "${subject.name}" saved locally and queued for cloud sync.`);
    return;
  }
  const path = `subjects/${subject.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: subject.id,
      curriculumId: subject.curriculumId,
      academicYear: subject.academicYear,
      classNumber: subject.classNumber,
      name: subject.name.slice(0, 120),
      verificationStatus: subject.verificationStatus,
      order: subject.order,
      isPublic: true,
    };
    if (subject.nameMl !== undefined) payload.nameMl = subject.nameMl.slice(0, 160);
    if (subject.code !== undefined) payload.code = subject.code.slice(0, 32);
    if (subject.medium !== undefined) payload.medium = subject.medium.slice(0, 32);
    if (subject.imageUrl !== undefined) payload.imageUrl = subject.imageUrl.slice(0, 1000);
    if (subject.iconName !== undefined) payload.iconName = subject.iconName.slice(0, 60);

    if (isNew) {
      await setDoc(doc(db, 'subjects', subject.id), { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'subjects', subject.id), payload);
    }
    removeFromPendingSyncQueue(subject.id);
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: subject.id,
        entityType: 'subject',
        action: 'save',
        data: subjectObj as unknown as Record<string, unknown>,
      });
      return;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSubjectRecord(subjectId: string): Promise<void> {
  markEntityDeleted('subject', subjectId);
  removeLocalSubject(subjectId);
  const chaps = getLocalChapters().filter((c) => c.subjectId === subjectId);
  chaps.forEach((c) => {
    markEntityDeleted('chapter', c.id);
    removeLocalChapter(c.id);
  });
  const mats = getLocalMaterials().filter((m) => m.subjectId === subjectId);
  mats.forEach((m) => {
    markEntityDeleted('material', m.id);
    removeLocalMaterial(m.id);
  });

  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: subjectId,
      entityType: 'subject',
      action: 'delete',
    });
    return;
  }
  try {
    const chapSnap = await getDocs(
      query(collection(db, 'chapters'), where('subjectId', '==', subjectId))
    );
    const batch = writeBatch(db);
    batch.delete(doc(db, 'subjects', subjectId));
    chapSnap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    removeFromPendingSyncQueue(subjectId);
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: subjectId,
        entityType: 'subject',
        action: 'delete',
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export async function reorderSubjects(orderedSubjects: Subject[]): Promise<void> {
  if (isQuotaExhausted()) return;
  try {
    const batch = writeBatch(db);
    orderedSubjects.forEach((sub, idx) => {
      batch.update(doc(db, 'subjects', sub.id), { order: idx + 1 });
    });
    await batch.commit();
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, 'subjects/reorder');
  }
}

export async function saveChapterRecord(chapter: Omit<Chapter, 'createdAt'>, isNew: boolean): Promise<void> {
  const chapterObj: Chapter = {
    ...chapter,
    createdAt: (chapter as Chapter).createdAt || new Date().toISOString(),
  };
  unmarkEntityDeleted('chapter', chapter.id);
  upsertLocalChapter(chapterObj);

  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: chapter.id,
      entityType: 'chapter',
      action: 'save',
      data: chapterObj as unknown as Record<string, unknown>,
    });
    console.warn(`Firestore daily write quota reached. Chapter "${chapter.name}" saved locally and queued for cloud sync.`);
    return;
  }
  const path = `chapters/${chapter.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: chapter.id,
      curriculumId: chapter.curriculumId,
      academicYear: (chapter.academicYear || '2025-26').slice(0, 32),
      classNumber: chapter.classNumber,
      subjectId: chapter.subjectId,
      chapterNumber: chapter.chapterNumber,
      name: chapter.name.slice(0, 200),
      order: chapter.order,
      verificationStatus: chapter.verificationStatus,
      isPublic: chapter.isPublic ?? true,
      updatedAt: serverTimestamp(),
    };
    if (chapter.nameMl !== undefined) payload.nameMl = chapter.nameMl.slice(0, 240);
    if (chapter.textbookEdition !== undefined) payload.textbookEdition = chapter.textbookEdition.slice(0, 80);
    if (chapter.thumbnailUrl !== undefined) payload.thumbnailUrl = chapter.thumbnailUrl.slice(0, 1000);
    if (chapter.summary !== undefined) payload.summary = chapter.summary.slice(0, 2000);

    if (isNew) {
      await setDoc(doc(db, 'chapters', chapter.id), { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'chapters', chapter.id), payload);
      // Synchronize attached materials if chapter number or name changed
      const matSnap = await getDocs(query(collection(db, 'materials'), where('chapterId', '==', chapter.id)));
      if (!matSnap.empty) {
        const batch = writeBatch(db);
        matSnap.forEach((d) => {
          batch.update(doc(db, 'materials', d.id), {
            chapterNumber: chapter.chapterNumber,
            chapterName: chapter.name.slice(0, 200),
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
    }
    removeFromPendingSyncQueue(chapter.id);
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: chapter.id,
        entityType: 'chapter',
        action: 'save',
        data: chapterObj as unknown as Record<string, unknown>,
      });
      return;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function bulkSaveChapters(
  chaptersList: Array<Omit<Chapter, 'createdAt'>>
): Promise<void> {
  const nowIso = new Date().toISOString();
  for (const ch of chaptersList) {
    const chapterObj: Chapter = {
      ...ch,
      createdAt: (ch as Chapter).createdAt || nowIso,
    };
    unmarkEntityDeleted('chapter', ch.id);
    upsertLocalChapter(chapterObj);
  }

  if (isQuotaExhausted()) {
    for (const ch of chaptersList) {
      addToPendingSyncQueue({
        id: ch.id,
        entityType: 'chapter',
        action: 'save',
        data: ch as unknown as Record<string, unknown>,
      });
    }
    return;
  }
  try {
    const batch = writeBatch(db);
    for (const ch of chaptersList) {
      const ref = doc(db, 'chapters', ch.id);
      const payload: Record<string, unknown> = {
        id: ch.id,
        curriculumId: ch.curriculumId,
        academicYear: ch.academicYear,
        classNumber: ch.classNumber,
        subjectId: ch.subjectId,
        chapterNumber: ch.chapterNumber,
        name: ch.name.slice(0, 200),
        order: ch.order,
        verificationStatus: ch.verificationStatus,
        isPublic: ch.isPublic ?? true,
        createdAt: serverTimestamp(),
      };
      if (ch.nameMl) payload.nameMl = ch.nameMl.slice(0, 240);
      if (ch.textbookEdition) payload.textbookEdition = ch.textbookEdition.slice(0, 80);
      if (ch.thumbnailUrl) payload.thumbnailUrl = ch.thumbnailUrl.slice(0, 1000);
      if (ch.summary) payload.summary = ch.summary.slice(0, 2000);
      batch.set(ref, payload);
    }
    await batch.commit();
    chaptersList.forEach((ch) => removeFromPendingSyncQueue(ch.id));
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      for (const ch of chaptersList) {
        addToPendingSyncQueue({
          id: ch.id,
          entityType: 'chapter',
          action: 'save',
          data: ch as unknown as Record<string, unknown>,
        });
      }
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, 'chapters/bulk');
  }
}

export async function renumberChaptersSequentially(
  subjectId: string,
  orderedChapters: Chapter[],
  syncMaterials = true
): Promise<void> {
  // Update local chapters first
  orderedChapters.forEach((ch, idx) => {
    upsertLocalChapter({ ...ch, chapterNumber: idx + 1, order: idx + 1 });
  });

  if (isQuotaExhausted()) return;
  try {
    const batch = writeBatch(db);
    orderedChapters.forEach((ch, idx) => {
      const newNum = idx + 1;
      const ref = doc(db, 'chapters', ch.id);
      batch.update(ref, {
        chapterNumber: newNum,
        order: newNum,
      });
    });

    if (syncMaterials) {
      const matSnap = await getDocs(query(collection(db, 'materials'), where('subjectId', '==', subjectId)));
      const chapNumMap = new Map(orderedChapters.map((ch, idx) => [ch.id, idx + 1]));
      matSnap.forEach((d) => {
        const mat = d.data() as Material;
        const newNum = chapNumMap.get(mat.chapterId);
        if (newNum && newNum !== mat.chapterNumber) {
          batch.update(doc(db, 'materials', d.id), {
            chapterNumber: newNum,
            updatedAt: serverTimestamp(),
          });
        }
      });
    }

    await batch.commit();
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, 'chapters/renumber');
  }
}

export async function moveChapterContent(
  fromChapterId: string,
  toChapter: Chapter
): Promise<{ movedMaterials: number; movedTests: number }> {
  // Update local materials
  const localMats = getLocalMaterials();
  localMats.forEach((m) => {
    if (m.chapterId === fromChapterId) {
      upsertLocalMaterial({
        ...m,
        chapterId: toChapter.id,
        chapterNumber: toChapter.chapterNumber,
        chapterName: toChapter.name,
      });
    }
  });

  if (isQuotaExhausted()) return { movedMaterials: 0, movedTests: 0 };
  try {
    const batch = writeBatch(db);
    let movedMaterials = 0;
    let movedTests = 0;

    const matSnap = await getDocs(query(collection(db, 'materials'), where('chapterId', '==', fromChapterId)));
    matSnap.forEach((d) => {
      batch.update(doc(db, 'materials', d.id), {
        chapterId: toChapter.id,
        chapterNumber: toChapter.chapterNumber,
        chapterName: toChapter.name,
        updatedAt: serverTimestamp(),
      });
      movedMaterials += 1;
    });

    const testSnap = await getDocs(query(collection(db, 'tests'), where('chapterId', '==', fromChapterId)));
    testSnap.forEach((d) => {
      batch.update(doc(db, 'tests', d.id), {
        chapterId: toChapter.id,
        updatedAt: serverTimestamp(),
      });
      movedTests += 1;
    });

    await batch.commit();
    return { movedMaterials, movedTests };
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return { movedMaterials: 0, movedTests: 0 };
    }
    handleFirestoreError(error, OperationType.UPDATE, `chapters/${fromChapterId}/move`);
    return { movedMaterials: 0, movedTests: 0 };
  }
}

export async function archiveChapterRecord(chapterId: string, archive: boolean): Promise<void> {
  const local = getLocalChapters();
  const existing = local.find((c) => c.id === chapterId);
  if (existing) {
    upsertLocalChapter({ ...existing, isPublic: !archive });
  }

  if (isQuotaExhausted()) return;
  try {
    await updateDoc(doc(db, 'chapters', chapterId), {
      isPublic: !archive,
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `chapters/${chapterId}/archive`);
  }
}

export async function deleteChapterWithAttachedContent(
  chapterId: string,
  deleteContent: boolean
): Promise<{ deletedMaterials: number; deletedTests: number }> {
  markEntityDeleted('chapter', chapterId);
  removeLocalChapter(chapterId);
  if (deleteContent) {
    const localMats = getLocalMaterials().filter((m) => m.chapterId === chapterId);
    localMats.forEach((m) => {
      markEntityDeleted('material', m.id);
      removeLocalMaterial(m.id);
    });
  }

  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: chapterId,
      entityType: 'chapter',
      action: 'delete',
    });
    return { deletedMaterials: 0, deletedTests: 0 };
  }
  try {
    const batch = writeBatch(db);
    let deletedMaterials = 0;
    let deletedTests = 0;

    if (deleteContent) {
      const matSnap = await getDocs(query(collection(db, 'materials'), where('chapterId', '==', chapterId)));
      for (const d of matSnap.docs) {
        const mat = d.data() as Material;
        if (mat.storageFileId?.startsWith('cf_')) {
          await deleteCloudFileRecord(mat.storageFileId).catch(() => {});
        }
        batch.delete(doc(db, 'materials', d.id));
        deletedMaterials += 1;
      }

      const testSnap = await getDocs(query(collection(db, 'tests'), where('chapterId', '==', chapterId)));
      testSnap.forEach((d) => {
        batch.delete(doc(db, 'tests', d.id));
        deletedTests += 1;
      });
    }

    batch.delete(doc(db, 'chapters', chapterId));
    await batch.commit();
    removeFromPendingSyncQueue(chapterId);
    return { deletedMaterials, deletedTests };
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: chapterId,
        entityType: 'chapter',
        action: 'delete',
      });
      return { deletedMaterials: 0, deletedTests: 0 };
    }
    handleFirestoreError(error, OperationType.DELETE, `chapters/${chapterId}`);
    return { deletedMaterials: 0, deletedTests: 0 };
  }
}

export async function reorderChapters(orderedChapters: Chapter[]): Promise<void> {
  orderedChapters.forEach((ch, idx) => {
    upsertLocalChapter({ ...ch, order: idx + 1 });
  });

  if (isQuotaExhausted()) return;
  try {
    const batch = writeBatch(db);
    orderedChapters.forEach((ch, idx) => {
      batch.update(doc(db, 'chapters', ch.id), { order: idx + 1 });
    });
    await batch.commit();
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, 'chapters/reorder');
  }
}

export async function deleteChapterRecord(chapterId: string): Promise<void> {
  markEntityDeleted('chapter', chapterId);
  removeLocalChapter(chapterId);
  if (isQuotaExhausted()) {
    addToPendingSyncQueue({
      id: chapterId,
      entityType: 'chapter',
      action: 'delete',
    });
    return;
  }
  try {
    await deleteDoc(doc(db, 'chapters', chapterId));
    removeFromPendingSyncQueue(chapterId);
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      addToPendingSyncQueue({
        id: chapterId,
        entityType: 'chapter',
        action: 'delete',
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `chapters/${chapterId}`);
  }
}

export async function saveAcademicYearRecord(year: Omit<AcademicYear, 'createdAt'>): Promise<void> {
  if (isQuotaExhausted()) return;
  try {
    await setDoc(doc(db, 'academicYears', year.id), {
      ...year,
      isPublic: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, `academicYears/${year.id}`);
  }
}

export async function saveTestWithQuestions(
  test: Omit<Test, 'createdAt' | 'updatedAt'>,
  questions: Omit<TestQuestion, 'createdAt'>[],
  isNew: boolean
): Promise<void> {
  if (isQuotaExhausted()) return;
  try {
    const batch = writeBatch(db);
    const testRef = doc(db, 'tests', test.id);
    const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0) || test.totalMarks;

    const testPayload: Record<string, unknown> = {
      id: test.id,
      curriculumId: test.curriculumId,
      academicYear: test.academicYear,
      classNumber: test.classNumber,
      subjectId: test.subjectId,
      title: test.title.slice(0, 200),
      category: test.category,
      durationMinutes: test.durationMinutes,
      totalMarks,
      passMarks: Math.min(test.passMarks, totalMarks),
      questionCount: questions.length,
      status: test.status,
      ownerId: test.ownerId,
      updatedAt: serverTimestamp(),
    };
    if (test.chapterId) testPayload.chapterId = test.chapterId;
    if (test.description) testPayload.description = test.description.slice(0, 2000);

    if (isNew) {
      batch.set(testRef, { ...testPayload, createdAt: serverTimestamp() });
    } else {
      batch.update(testRef, testPayload);
    }

    for (const q of questions) {
      const qRef = doc(db, 'testQuestions', q.id);
      const qPayload: Record<string, unknown> = {
        id: q.id,
        testId: test.id,
        order: q.order,
        questionType: q.questionType,
        prompt: q.prompt.slice(0, 2000),
        correctAnswer: q.correctAnswer.slice(0, 1500),
        marks: q.marks || 1,
        status: test.status,
        ownerId: test.ownerId,
        createdAt: serverTimestamp(),
      };
      if (q.options && q.options.length > 0) qPayload.options = q.options.slice(0, 8);
      if (q.matchPairs && q.matchPairs.length > 0) qPayload.matchPairs = q.matchPairs.slice(0, 10);
      if (q.explanation) qPayload.explanation = q.explanation.slice(0, 2000);
      batch.set(qRef, qPayload);
    }

    await batch.commit();
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `tests/${test.id}`);
  }
}

export async function toggleTestPublish(test: Test): Promise<void> {
  if (isQuotaExhausted()) return;
  const nextStatus = test.status === 'published' ? 'draft' : 'published';
  try {
    const qSnap = await getDocs(query(collection(db, 'testQuestions'), where('testId', '==', test.id)));
    const batch = writeBatch(db);
    batch.update(doc(db, 'tests', test.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    qSnap.forEach((d) => {
      batch.update(d.ref, { status: nextStatus });
    });
    await batch.commit();
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `tests/${test.id}`);
  }
}

export async function deleteTestRecord(testId: string): Promise<void> {
  if (isQuotaExhausted()) return;
  try {
    const qSnap = await getDocs(query(collection(db, 'testQuestions'), where('testId', '==', testId)));
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tests', testId));
    qSnap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `tests/${testId}`);
  }
}

export async function upsertStudentProgress(
  uid: string,
  material: Material,
  patch: {
    lastPositionSeconds?: number;
    lastPage?: number;
    totalPages?: number;
    completed?: boolean;
    saved?: boolean;
  }
): Promise<void> {
  // Always update local storage first (instant, works offline, preserves student resume point)
  try {
    const key = `eirvano_progress_${uid}`;
    const raw = window.localStorage.getItem(key);
    const map = raw ? JSON.parse(raw) : {};
    const existing = map[material.id] || {
      uid,
      materialId: material.id,
      materialType: material.materialType,
      curriculumId: material.curriculumId,
      classNumber: material.classNumber,
      subjectId: material.subjectId,
      chapterId: material.chapterId,
      title: material.title,
      completed: false,
      saved: false,
    };
    if (typeof patch.lastPositionSeconds === 'number') existing.lastPositionSeconds = patch.lastPositionSeconds;
    if (typeof patch.lastPage === 'number') existing.lastPage = patch.lastPage;
    if (typeof patch.totalPages === 'number') existing.totalPages = patch.totalPages;
    if (typeof patch.completed === 'boolean') existing.completed = patch.completed;
    if (typeof patch.saved === 'boolean') existing.saved = patch.saved;
    map[material.id] = existing;
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }

  // If this is merely playback/page scrub update (without explicit completed or saved flag),
  // NEVER write to Firestore! Ephemeral scrub position is saved in localStorage.
  const isExplicitAction = typeof patch.completed === 'boolean' || typeof patch.saved === 'boolean';
  if (!isExplicitAction) {
    return;
  }

  if (isQuotaExhausted() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

  const path = `users/${uid}/progress/${material.id}`;
  const ref = doc(db, 'users', uid, 'progress', material.id);
  try {
    const payload: Record<string, unknown> = {
      uid,
      materialId: material.id,
      materialType: material.materialType,
      curriculumId: material.curriculumId,
      classNumber: material.classNumber,
      subjectId: material.subjectId,
      chapterId: material.chapterId,
      title: material.title.slice(0, 200),
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.completed === 'boolean') payload.completed = patch.completed;
    if (typeof patch.saved === 'boolean') payload.saved = patch.saved;

    await setDoc(ref, payload, { merge: true });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      console.warn('Firestore daily write quota reached; progress stored locally.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleCompletedChapter(uid: string, chapter: Chapter, markCompleted: boolean): Promise<void> {
  try {
    const key = `eirvano_completed_${uid}`;
    const raw = window.localStorage.getItem(key);
    const map = raw ? JSON.parse(raw) : {};
    if (markCompleted) {
      map[chapter.id] = {
        uid,
        chapterId: chapter.id,
        curriculumId: chapter.curriculumId,
        classNumber: chapter.classNumber,
        subjectId: chapter.subjectId,
      };
    } else {
      delete map[chapter.id];
    }
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }

  if (isQuotaExhausted() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

  const path = `users/${uid}/completedChapters/${chapter.id}`;
  const ref = doc(db, 'users', uid, 'completedChapters', chapter.id);
  try {
    if (markCompleted) {
      await setDoc(ref, {
        uid,
        chapterId: chapter.id,
        curriculumId: chapter.curriculumId,
        classNumber: chapter.classNumber,
        subjectId: chapter.subjectId,
        completedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      console.warn('Firestore daily write quota reached; chapter completion stored locally.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitTestAttemptRecord(uid: string, attempt: Omit<TestAttempt, 'id' | 'uid' | 'submittedAt'>): Promise<string> {
  const attemptId = makeSafeId('att');
  try {
    const key = `eirvano_attempts_${uid}`;
    const raw = window.localStorage.getItem(key);
    const list: TestAttempt[] = raw ? JSON.parse(raw) : [];
    list.unshift({
      ...attempt,
      id: attemptId,
      uid,
      submittedAt: new Date().toISOString(),
    });
    window.localStorage.setItem(key, JSON.stringify(list.slice(0, 100)));
  } catch {
    // ignore
  }

  if (isQuotaExhausted() || (typeof navigator !== 'undefined' && !navigator.onLine)) return attemptId;

  const path = `users/${uid}/testAttempts/${attemptId}`;
  try {
    const payload: Record<string, unknown> = {
      uid,
      testId: attempt.testId,
      testTitle: attempt.testTitle.slice(0, 200),
      curriculumId: attempt.curriculumId,
      classNumber: attempt.classNumber,
      subjectId: attempt.subjectId,
      category: attempt.category,
      score: Math.max(0, Math.round(attempt.score)),
      totalMarks: Math.max(1, Math.round(attempt.totalMarks)),
      percentage: Math.min(100, Math.max(0, Math.round(attempt.percentage))),
      responses: attempt.responses.slice(0, 150),
      timeSpentSeconds: Math.max(0, Math.round(attempt.timeSpentSeconds)),
      submittedAt: serverTimestamp(),
    };
    if (attempt.chapterId) payload.chapterId = attempt.chapterId;

    await setDoc(doc(db, 'users', uid, 'testAttempts', attemptId), payload);
    return attemptId;
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return attemptId;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCurriculumEdition(curriculumId: CurriculumId, activeEdition: string): Promise<void> {
  if (isQuotaExhausted()) return;
  try {
    await updateDoc(doc(db, 'curricula', curriculumId), {
      activeEdition: activeEdition.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, `curricula/${curriculumId}`);
  }
}

export type { Curriculum, AcademicYear, ClassLevel, LanguageCode };
