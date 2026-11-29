import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { isCloudFileCachedOffline, isCloudFileUrl, resolveCloudFileUrl } from './cloudFileStorage';
import { getTestQuestionsOfflineCache, saveTestQuestionsOfflineCache } from './firestoreService';
import { Material, Test, TestQuestion } from '../types';

const STORAGE_CACHE_NAME = 'eirvano-storage-files';
const STATIC_CACHE_NAME = 'eirvano-static-media';

export interface OfflineSyncProgress {
  completed: number;
  total: number;
  currentTitle: string;
}

export interface OfflineSyncResult {
  cachedFiles: number;
  cachedTests: number;
  skippedExternal: number;
}

export interface OfflineReadinessSummary {
  cachedFiles: number;
  totalOfflineCapableFiles: number;
  cachedTests: number;
  totalTests: number;
}

function isLocalCacheableUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/storage/files/')) return true;
  if (trimmed.startsWith('./assets/') || trimmed.startsWith('/assets/')) return true;
  if (trimmed.startsWith('./src/assets/') || trimmed.startsWith('/src/assets/')) return true;
  if (trimmed.startsWith('./pwa-') || trimmed.startsWith('/pwa-')) return true;
  return false;
}

async function isUrlCachedInStorage(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const absUrl = new URL(url, window.location.href).href;
    const match = await window.caches.match(absUrl);
    return Boolean(match);
  } catch {
    return false;
  }
}

async function cacheFetchableUrl(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window) || !url) return false;
  try {
    const absUrl = new URL(url, window.location.href);
    if (absUrl.origin !== window.location.origin) return false;

    const cacheName = absUrl.pathname.startsWith('/api/storage/files/')
      ? STORAGE_CACHE_NAME
      : STATIC_CACHE_NAME;
    const cache = await window.caches.open(cacheName);
    const existing = await cache.match(absUrl.href);
    if (existing) return true;

    const resp = await fetch(absUrl.href, { credentials: 'same-origin' });
    if (resp.ok && resp.status === 200) {
      await cache.put(absUrl.href, resp);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function isMaterialCachedOffline(material: Material): Promise<boolean> {
  if (!material.fileUrl) return false;
  if (material.fileUrl.startsWith('data:')) return true;
  if (isCloudFileUrl(material.fileUrl)) {
    return isCloudFileCachedOffline(material.fileUrl);
  }
  if (isLocalCacheableUrl(material.fileUrl)) {
    return isUrlCachedInStorage(material.fileUrl);
  }
  return false;
}

export async function cacheSingleMaterialOffline(material: Material): Promise<boolean> {
  let ok = false;
  if (isCloudFileUrl(material.fileUrl)) {
    try {
      await resolveCloudFileUrl(material.fileUrl);
      ok = true;
    } catch {
      ok = false;
    }
  } else if (isLocalCacheableUrl(material.fileUrl)) {
    ok = await cacheFetchableUrl(material.fileUrl);
  } else if (material.fileUrl.startsWith('data:')) {
    ok = true;
  }

  if (material.thumbnailUrl) {
    if (isCloudFileUrl(material.thumbnailUrl)) {
      await resolveCloudFileUrl(material.thumbnailUrl).catch(() => {});
    } else if (isLocalCacheableUrl(material.thumbnailUrl)) {
      await cacheFetchableUrl(material.thumbnailUrl).catch(() => {});
    }
  }
  return ok;
}

export async function getOfflineReadinessSummary(
  materials: Material[],
  tests: Test[]
): Promise<OfflineReadinessSummary> {
  const publishedMaterials = materials.filter((m) => m.status === 'published');
  const offlineCapable = publishedMaterials.filter(
    (m) =>
      isCloudFileUrl(m.fileUrl) ||
      isLocalCacheableUrl(m.fileUrl) ||
      m.fileUrl.startsWith('data:')
  );

  const checks = await Promise.all(offlineCapable.map((m) => isMaterialCachedOffline(m)));
  const cachedFiles = checks.filter(Boolean).length;

  const publishedTests = tests.filter((t) => t.status === 'published');
  const cachedTests = publishedTests.filter((t) => getTestQuestionsOfflineCache(t.id).length > 0).length;

  return {
    cachedFiles,
    totalOfflineCapableFiles: offlineCapable.length,
    cachedTests,
    totalTests: publishedTests.length,
  };
}

export async function syncAllAppContentForOffline(params: {
  materials: Material[];
  tests: Test[];
  includeVideos?: boolean;
  onProgress?: (progress: OfflineSyncProgress) => void;
}): Promise<OfflineSyncResult> {
  const { materials, tests, includeVideos = true, onProgress } = params;
  const publishedMaterials = materials.filter((m) => m.status === 'published');
  const targetMaterials = publishedMaterials.filter((m) => {
    if (!includeVideos && m.materialType === 'video') return false;
    return isCloudFileUrl(m.fileUrl) || isLocalCacheableUrl(m.fileUrl);
  });
  const skippedExternal = publishedMaterials.length - targetMaterials.length;

  const publishedTests = tests.filter((t) => t.status === 'published');
  const total = targetMaterials.length + publishedTests.length + 1;
  let completed = 0;
  let cachedFiles = 0;
  let cachedTests = 0;

  onProgress?.({ completed, total, currentTitle: 'Core website & images' });
  await Promise.all([
    cacheFetchableUrl('./pwa-192x192.png'),
    cacheFetchableUrl('./pwa-512x512.png'),
    cacheFetchableUrl('./assets/aistudio/file_0000000027d482089bcdc47b4c731690_ebf7901b.png'),
    cacheFetchableUrl('./src/assets/images/video_lecture_thumb_1795801510006.jpg'),
  ]);
  completed += 1;

  for (const mat of targetMaterials) {
    onProgress?.({ completed, total, currentTitle: mat.title });
    const ok = await cacheSingleMaterialOffline(mat);
    if (ok) cachedFiles += 1;
    completed += 1;
  }

  for (const test of publishedTests) {
    onProgress?.({ completed, total, currentTitle: test.title });
    try {
      const existing = getTestQuestionsOfflineCache(test.id);
      if (existing.length === 0 || (typeof navigator !== 'undefined' && navigator.onLine)) {
        const snap = await getDocs(
          query(
            collection(db, 'testQuestions'),
            where('testId', '==', test.id),
            where('status', '==', 'published')
          )
        );
        const questions = snap.docs
          .map((d) => ({ ...(d.data() as TestQuestion), id: d.id }))
          .sort((a, b) => a.order - b.order);
        if (questions.length > 0) {
          saveTestQuestionsOfflineCache(test.id, questions);
        }
      }
      if (getTestQuestionsOfflineCache(test.id).length > 0) {
        cachedTests += 1;
      }
    } catch {
      // Keep any previously cached test questions
    }
    completed += 1;
  }

  onProgress?.({ completed: total, total, currentTitle: 'Offline sync complete' });
  return { cachedFiles, cachedTests, skippedExternal };
}

let autoWarmStarted = false;

export function scheduleAutoWarmOfflineContent(materials: Material[], tests: Test[]): void {
  if (autoWarmStarted) return;
  if (typeof window === 'undefined' || !navigator.onLine) return;
  if (materials.length === 0 && tests.length === 0) return;

  autoWarmStarted = true;
  const runWarm = async () => {
    try {
      await syncAllAppContentForOffline({
        materials: materials.filter(
          (m) => m.materialType !== 'video' && (m.fileSizeBytes || 0) <= 8 * 1024 * 1024
        ),
        tests,
        includeVideos: false,
      });
    } catch {
      // Non-blocking background warm-up
    }
  };

  window.setTimeout(() => {
    void runWarm();
  }, 2500);
}
