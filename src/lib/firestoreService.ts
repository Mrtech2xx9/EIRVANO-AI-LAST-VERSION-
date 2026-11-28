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
import { auth, db, handleFirestoreError, isQuotaExhaustedError, OperationType, OWNER_EMAIL } from './firebase';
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

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export async function syncUserOnSignIn(params: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}): Promise<UserProfile> {
  const isOwnerUser = params.emailVerified && params.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
  const profileRef = doc(db, 'users', params.uid);
  const privateRef = doc(db, 'users', params.uid, 'private', 'info');

  try {
    const existingSnap = await getDoc(profileRef);
    const nowProfile: UserProfile = existingSnap.exists()
      ? (existingSnap.data() as UserProfile)
      : {
          uid: params.uid,
          displayName: params.displayName || 'Student',
          role: isOwnerUser ? 'owner' : 'student',
          preferredCurriculum: 'kerala_scert',
          preferredClass: 8,
          language: 'en',
        };

    if (!existingSnap.exists()) {
      await setDoc(profileRef, {
        uid: params.uid,
        displayName: (params.displayName || 'Student').slice(0, 120),
        role: isOwnerUser ? 'owner' : 'student',
        preferredCurriculum: 'kerala_scert',
        preferredClass: 8,
        language: 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (isOwnerUser && nowProfile.role !== 'owner') {
      await updateDoc(profileRef, {
        role: 'owner',
        updatedAt: serverTimestamp(),
      });
      nowProfile.role = 'owner';
    }

    const privateSnap = await getDoc(privateRef);
    const trimmedEmail = params.email.slice(0, 254);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid: params.uid,
        email: trimmedEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (privateSnap.data()?.email !== trimmedEmail) {
      await updateDoc(privateRef, {
        email: trimmedEmail,
        updatedAt: serverTimestamp(),
      });
    }

    if (isOwnerUser) {
      const adminRef = doc(db, 'admins', params.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid: params.uid,
          grantedAt: serverTimestamp(),
        });
      }
    }

    return nowProfile;
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      console.warn('Firestore daily write quota exceeded during sign-in sync; continuing with local profile.');
      return {
        uid: params.uid,
        displayName: params.displayName || 'Student',
        role: isOwnerUser ? 'owner' : 'student',
        preferredCurriculum: 'kerala_scert',
        preferredClass: 8,
        language: 'en',
      };
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'preferredCurriculum' | 'preferredClass' | 'language'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      console.warn('Firestore daily write quota exceeded; preference kept locally for this session.');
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
      console.warn('Firestore daily write quota exceeded during seed check; using local seed fallback.');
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
      return 0;
    }
    handleFirestoreError(error, OperationType.DELETE, 'chapters/cleanup');
  }
}

export function subscribeSiteSettings(
  onData: (settings: SiteSettings) => void
): Unsubscribe {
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
        onData({ ...data, id: snap.id });
      } else {
        onData(DEFAULT_SITE_SETTINGS);
      }
    },
    () => {
      onData(DEFAULT_SITE_SETTINGS);
    }
  );
}

export async function saveSiteSettingsRecord(
  settings: Omit<SiteSettings, 'id' | 'updatedAt' | 'isPublic'>
): Promise<void> {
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

export function subscribePublicCollection<T>(
  collectionName: string,
  onData: (items: T[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, collectionName), where('isPublic', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, collectionName);
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export function subscribeMaterials(
  isOwner: boolean,
  onData: (items: Material[]) => void
): Unsubscribe {
  const q = isOwner
    ? collection(db, 'materials')
    : query(collection(db, 'materials'), where('status', '==', 'published'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as Material), id: d.id })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'materials');
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export function subscribeTests(
  isOwner: boolean,
  onData: (items: Test[]) => void
): Unsubscribe {
  const q = isOwner
    ? collection(db, 'tests')
    : query(collection(db, 'tests'), where('status', '==', 'published'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as Test), id: d.id })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tests');
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export function subscribeChapters(
  isOwner: boolean,
  onData: (items: Chapter[]) => void
): Unsubscribe {
  const q = isOwner
    ? collection(db, 'chapters')
    : query(collection(db, 'chapters'), where('isPublic', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as Chapter), id: d.id })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'chapters');
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export function subscribeTestQuestions(
  testId: string,
  isOwner: boolean,
  onData: (items: TestQuestion[]) => void
): Unsubscribe {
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
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'testQuestions');
      } catch {
        // Logged by handleFirestoreError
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
  return onSnapshot(
    collection(db, 'users', uid, 'progress'),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as StudentProgress));
    },
    (error) => {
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
  return onSnapshot(
    collection(db, 'users', uid, 'completedChapters'),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as CompletedChapter));
    },
    (error) => {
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
  return onSnapshot(
    collection(db, 'users', uid, 'testAttempts'),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as TestAttempt), id: d.id })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/testAttempts`);
      } catch {
        // Logged by handleFirestoreError
      }
    }
  );
}

export async function logUploadAction(entry: Omit<UploadHistoryLog, 'id' | 'createdAt'>): Promise<void> {
  const id = makeSafeId('log');
  try {
    await setDoc(doc(db, 'uploadHistory', id), {
      ...entry,
      id,
      title: entry.title.slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      console.warn('Firestore daily write quota exceeded; skipping upload history log.');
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
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function toggleMaterialPublish(material: Material): Promise<void> {
  const nextStatus = material.status === 'published' ? 'draft' : 'published';
  const path = `materials/${material.id}`;
  try {
    await updateDoc(doc(db, 'materials', material.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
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
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaterialRecord(material: Material): Promise<void> {
  const path = `materials/${material.id}`;
  try {
    await deleteDoc(doc(db, 'materials', material.id));
    const cloudFileId =
      extractCloudFileId(material.fileUrl) ||
      (material.storageFileId?.startsWith('cf_') ? material.storageFileId : null);
    if (cloudFileId) {
      await deleteCloudFileRecord(cloudFileId).catch(() => {});
    } else if (material.storageFileId && auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      await fetch(`/api/storage/files/${encodeURIComponent(material.storageFileId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    await logUploadAction({
      ownerId: auth.currentUser?.uid || material.ownerId,
      action: 'delete',
      materialId: material.id,
      title: material.title,
      materialType: material.materialType,
      fileSizeBytes: material.fileSizeBytes || 0,
      status: 'deleted',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSubjectRecord(subject: Omit<Subject, 'createdAt'>, isNew: boolean): Promise<void> {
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
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSubjectRecord(subjectId: string): Promise<void> {
  try {
    const chapSnap = await getDocs(
      query(collection(db, 'chapters'), where('subjectId', '==', subjectId))
    );
    const batch = writeBatch(db);
    batch.delete(doc(db, 'subjects', subjectId));
    chapSnap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export async function reorderSubjects(orderedSubjects: Subject[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    orderedSubjects.forEach((sub, idx) => {
      batch.update(doc(db, 'subjects', sub.id), { order: idx + 1 });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'subjects/reorder');
  }
}

export async function saveChapterRecord(chapter: Omit<Chapter, 'createdAt'>, isNew: boolean): Promise<void> {
  const path = `chapters/${chapter.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: chapter.id,
      curriculumId: chapter.curriculumId,
      academicYear: chapter.academicYear,
      classNumber: chapter.classNumber,
      subjectId: chapter.subjectId,
      chapterNumber: chapter.chapterNumber,
      name: chapter.name.slice(0, 200),
      order: chapter.order,
      verificationStatus: chapter.verificationStatus,
      isPublic: chapter.isPublic ?? true,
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
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function bulkSaveChapters(
  chaptersList: Array<Omit<Chapter, 'createdAt'>>
): Promise<void> {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'chapters/bulk');
  }
}

export async function renumberChaptersSequentially(
  subjectId: string,
  orderedChapters: Chapter[],
  syncMaterials = true
): Promise<void> {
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
    handleFirestoreError(error, OperationType.UPDATE, 'chapters/renumber');
  }
}

export async function moveChapterContent(
  fromChapterId: string,
  toChapter: Chapter
): Promise<{ movedMaterials: number; movedTests: number }> {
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
    handleFirestoreError(error, OperationType.UPDATE, `chapters/${fromChapterId}/move`);
    return { movedMaterials: 0, movedTests: 0 };
  }
}

export async function archiveChapterRecord(chapterId: string, archive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'chapters', chapterId), {
      isPublic: !archive,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chapters/${chapterId}/archive`);
  }
}

export async function deleteChapterWithAttachedContent(
  chapterId: string,
  deleteContent: boolean
): Promise<{ deletedMaterials: number; deletedTests: number }> {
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
    return { deletedMaterials, deletedTests };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chapters/${chapterId}`);
    return { deletedMaterials: 0, deletedTests: 0 };
  }
}

export async function reorderChapters(orderedChapters: Chapter[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    orderedChapters.forEach((ch, idx) => {
      batch.update(doc(db, 'chapters', ch.id), { order: idx + 1 });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'chapters/reorder');
  }
}

export async function deleteChapterRecord(chapterId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chapters', chapterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chapters/${chapterId}`);
  }
}

export async function saveAcademicYearRecord(year: Omit<AcademicYear, 'createdAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'academicYears', year.id), {
      ...year,
      isPublic: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `academicYears/${year.id}`);
  }
}

export async function saveTestWithQuestions(
  test: Omit<Test, 'createdAt' | 'updatedAt'>,
  questions: Omit<TestQuestion, 'createdAt'>[],
  isNew: boolean
): Promise<void> {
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
    handleFirestoreError(error, OperationType.WRITE, `tests/${test.id}`);
  }
}

export async function toggleTestPublish(test: Test): Promise<void> {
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
    handleFirestoreError(error, OperationType.UPDATE, `tests/${test.id}`);
  }
}

export async function deleteTestRecord(testId: string): Promise<void> {
  try {
    const qSnap = await getDocs(query(collection(db, 'testQuestions'), where('testId', '==', testId)));
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tests', testId));
    qSnap.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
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
  const path = `users/${uid}/progress/${material.id}`;
  const ref = doc(db, 'users', uid, 'progress', material.id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid,
        materialId: material.id,
        materialType: material.materialType,
        curriculumId: material.curriculumId,
        classNumber: material.classNumber,
        subjectId: material.subjectId,
        chapterId: material.chapterId,
        title: material.title.slice(0, 200),
        completed: patch.completed ?? false,
        saved: patch.saved ?? false,
        updatedAt: serverTimestamp(),
      };
      if (typeof patch.lastPositionSeconds === 'number') {
        payload.lastPositionSeconds = Math.max(0, Math.round(patch.lastPositionSeconds));
      }
      if (typeof patch.lastPage === 'number') {
        payload.lastPage = Math.max(1, Math.round(patch.lastPage));
      }
      if (typeof patch.totalPages === 'number') {
        payload.totalPages = Math.max(1, Math.round(patch.totalPages));
      }
      await setDoc(ref, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (typeof patch.lastPositionSeconds === 'number') {
        updatePayload.lastPositionSeconds = Math.max(0, Math.round(patch.lastPositionSeconds));
      }
      if (typeof patch.lastPage === 'number') {
        updatePayload.lastPage = Math.max(1, Math.round(patch.lastPage));
      }
      if (typeof patch.totalPages === 'number') {
        updatePayload.totalPages = Math.max(1, Math.round(patch.totalPages));
      }
      if (typeof patch.completed === 'boolean') updatePayload.completed = patch.completed;
      if (typeof patch.saved === 'boolean') updatePayload.saved = patch.saved;
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      console.warn('Firestore daily write quota exceeded; skipping progress sync.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleCompletedChapter(uid: string, chapter: Chapter, markCompleted: boolean): Promise<void> {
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
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitTestAttemptRecord(uid: string, attempt: Omit<TestAttempt, 'id' | 'uid' | 'submittedAt'>): Promise<string> {
  const attemptId = makeSafeId('att');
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
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCurriculumEdition(curriculumId: CurriculumId, activeEdition: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'curricula', curriculumId), {
      activeEdition: activeEdition.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `curricula/${curriculumId}`);
  }
}

export type { Curriculum, AcademicYear, ClassLevel, LanguageCode };
