import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db, handleFirestoreError, isQuotaExhausted, isQuotaExhaustedError, markQuotaExhausted, OperationType } from './firebase';

export const CLOUD_FILE_PREFIX = 'cloudfile://';
export const MAX_DIRECT_CLOUD_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB safe ceiling for free-tier Firestore daily write units
export const CHUNK_BYTE_SIZE = 512 * 1024; // 512 KB raw binary -> ~699 KB Base64 (< 1 MB Firestore limit)

export interface CloudFileMetadata {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  chunkCount: number;
  isPublic: boolean;
  ownerId: string;
}

export interface UploadedCloudFileResult {
  storageFileId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileUrl: string;
}

const MAX_CACHED_OBJECT_URLS = 8;
const OFFLINE_CLOUDFILE_CACHE = 'eirvano-offline-cloudfiles-v1';
const resolvedObjectUrlCache = new Map<string, Promise<string>>();
const resolvedRawUrlMap = new Map<string, string>();

function offlineCloudFileCacheKey(fileId: string): string {
  return `https://eirvano-offline.local/cloudfiles/${encodeURIComponent(fileId)}`;
}

async function readCloudBlobFromCache(fileId: string): Promise<Blob | null> {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return null;
    const cache = await window.caches.open(OFFLINE_CLOUDFILE_CACHE);
    const resp = await cache.match(offlineCloudFileCacheKey(fileId));
    if (!resp) return null;
    return await resp.blob();
  } catch {
    return null;
  }
}

async function writeCloudBlobToCache(fileId: string, blob: Blob, fileName?: string): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    const cache = await window.caches.open(OFFLINE_CLOUDFILE_CACHE);
    const headers = new Headers({
      'Content-Type': blob.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(fileName || fileId),
    });
    await cache.put(offlineCloudFileCacheKey(fileId), new Response(blob, { headers }));
  } catch {
    // Ignore CacheStorage quota errors
  }
}

async function removeCloudBlobFromCache(fileId: string): Promise<void> {
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    const cache = await window.caches.open(OFFLINE_CLOUDFILE_CACHE);
    await cache.delete(offlineCloudFileCacheKey(fileId));
  } catch {
    // ignore
  }
}

export async function isCloudFileCachedOffline(rawUrl?: string | null): Promise<boolean> {
  const fileId = extractCloudFileId(rawUrl);
  if (!fileId) return false;
  try {
    if (typeof window === 'undefined' || !('caches' in window)) return false;
    const cache = await window.caches.open(OFFLINE_CLOUDFILE_CACHE);
    const match = await cache.match(offlineCloudFileCacheKey(fileId));
    return Boolean(match);
  } catch {
    return false;
  }
}

function evictOldestCachedUrlIfNeeded(keepFileId: string): void {
  if (resolvedObjectUrlCache.size < MAX_CACHED_OBJECT_URLS) return;
  for (const oldestKey of resolvedObjectUrlCache.keys()) {
    if (oldestKey === keepFileId) continue;
    resolvedObjectUrlCache.delete(oldestKey);
    const oldBlobUrl = resolvedRawUrlMap.get(oldestKey);
    if (oldBlobUrl && oldBlobUrl.startsWith('blob:')) {
      URL.revokeObjectURL(oldBlobUrl);
    }
    resolvedRawUrlMap.delete(oldestKey);
    if (resolvedObjectUrlCache.size < MAX_CACHED_OBJECT_URLS) break;
  }
}

export function isCloudFileUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith(CLOUD_FILE_PREFIX));
}

export function extractCloudFileId(url?: string | null): string | null {
  if (!url || !url.startsWith(CLOUD_FILE_PREFIX)) return null;
  const id = url.slice(CLOUD_FILE_PREFIX.length).trim();
  return id || null;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const sliceSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const sub = bytes.subarray(i, i + sliceSize);
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function generateCloudFileId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `cf_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export async function uploadFileToFirestoreCloud(
  file: File,
  ownerUid: string,
  onProgress?: (percent: number) => void
): Promise<UploadedCloudFileResult> {
  if (isQuotaExhausted()) {
    throw new Error(
      'Firestore daily write quota reached (resets at Pacific midnight). Please use YouTube or Google Drive links for your videos/PDFs instead.'
    );
  }
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }
  if (file.size > MAX_DIRECT_CLOUD_UPLOAD_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `"${file.name}" is ${sizeMb} MB, which exceeds the 10 MB direct database upload limit. For larger videos or PDFs, use YouTube or Google Drive links (uses virtually 0 database quota) or connect Google Drive.`
    );
  }

  const fileId = generateCloudFileId();
  const safeName = (file.name || 'uploaded_file').slice(0, 260);
  const safeMime = (file.type || 'application/octet-stream').slice(0, 120);
  const buffer = await file.arrayBuffer();
  const allBytes = new Uint8Array(buffer);
  const totalChunks = Math.max(1, Math.ceil(allBytes.length / CHUNK_BYTE_SIZE));

  try {
    await setDoc(doc(db, 'cloudFiles', fileId), {
      id: fileId,
      fileName: safeName,
      mimeType: safeMime,
      fileSizeBytes: allBytes.length,
      chunkCount: totalChunks,
      isPublic: true,
      ownerId: ownerUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('resource-exhausted') || msg.includes('Quota')) {
      markQuotaExhausted();
      throw new Error(
        'Quota exceeded: Daily free Firestore write limit reached. It resets tomorrow; meanwhile use YouTube or Google Drive links for uploads.'
      );
    }
    handleFirestoreError(error, OperationType.CREATE, `cloudFiles/${fileId}`);
  }

  onProgress?.(5);

  const CONCURRENCY = 4;
  let completed = 0;

  for (let startIdx = 0; startIdx < totalChunks; startIdx += CONCURRENCY) {
    const batchIndexes: number[] = [];
    for (let j = startIdx; j < Math.min(totalChunks, startIdx + CONCURRENCY); j += 1) {
      batchIndexes.push(j);
    }

    await Promise.all(
      batchIndexes.map(async (chunkIndex) => {
        const byteStart = chunkIndex * CHUNK_BYTE_SIZE;
        const byteEnd = Math.min(allBytes.length, byteStart + CHUNK_BYTE_SIZE);
        const chunkBytes = allBytes.subarray(byteStart, byteEnd);
        const b64 = uint8ToBase64(chunkBytes);
        const chunkId = `c${chunkIndex}`;

        try {
          await setDoc(doc(db, 'cloudFiles', fileId, 'chunks', chunkId), {
            id: chunkId,
            fileId,
            index: chunkIndex,
            data: b64,
            isPublic: true,
            ownerId: ownerUid,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          if (msg.includes('resource-exhausted') || msg.includes('Quota')) {
            markQuotaExhausted();
            throw new Error(
              'Quota exceeded: Daily free Firestore write limit reached. It resets tomorrow; meanwhile use YouTube or Google Drive links.'
            );
          }
          handleFirestoreError(error, OperationType.CREATE, `cloudFiles/${fileId}/chunks/${chunkId}`);
        }

        completed += 1;
        onProgress?.(Math.min(99, Math.round(5 + (completed / totalChunks) * 94)));
      })
    );
  }

  onProgress?.(100);

  return {
    storageFileId: fileId,
    fileName: safeName,
    mimeType: safeMime,
    fileSizeBytes: allBytes.length,
    fileUrl: `${CLOUD_FILE_PREFIX}${fileId}`,
  };
}

export async function resolveCloudFileUrl(rawUrl?: string | null): Promise<string> {
  if (!rawUrl) return '';
  if (!rawUrl.startsWith(CLOUD_FILE_PREFIX)) return rawUrl;

  const fileId = extractCloudFileId(rawUrl);
  if (!fileId) return '';

  const cached = resolvedObjectUrlCache.get(fileId);
  if (cached) {
    // Refresh LRU order
    resolvedObjectUrlCache.delete(fileId);
    resolvedObjectUrlCache.set(fileId, cached);
    return cached;
  }

  evictOldestCachedUrlIfNeeded(fileId);

  const loadPromise = (async () => {
    try {
      // 1. Check persistent browser CacheStorage first (works instantaneously offline & online)
      const cachedBlob = await readCloudBlobFromCache(fileId);
      if (cachedBlob && cachedBlob.size > 0) {
        const objectUrl = URL.createObjectURL(cachedBlob);
        resolvedRawUrlMap.set(fileId, objectUrl);
        return objectUrl;
      }

      // 2. Load metadata & chunks from Firestore (also backed by IndexedDB offline cache if visited before)
      const metaSnap = await getDoc(doc(db, 'cloudFiles', fileId));
      if (!metaSnap.exists()) {
        throw new Error('Cloud file record no longer exists.');
      }
      const meta = metaSnap.data() as CloudFileMetadata;

      const chunksSnap = await getDocs(
        query(collection(db, 'cloudFiles', fileId, 'chunks'), where('isPublic', '==', true))
      );

      const chunks = chunksSnap.docs
        .map((d) => d.data() as { index: number; data: string })
        .sort((a, b) => a.index - b.index);

      if (chunks.length === 0) {
        throw new Error('Cloud file data chunks are missing.');
      }

      const byteParts = chunks.map((ch) => base64ToUint8(ch.data));
      const blob = new Blob(byteParts as BlobPart[], {
        type: meta.mimeType || 'application/octet-stream',
      });
      await writeCloudBlobToCache(fileId, blob, meta.fileName);
      const objectUrl = URL.createObjectURL(blob);
      resolvedRawUrlMap.set(fileId, objectUrl);
      return objectUrl;
    } catch (error) {
      resolvedObjectUrlCache.delete(fileId);
      resolvedRawUrlMap.delete(fileId);
      throw error;
    }
  })();

  resolvedObjectUrlCache.set(fileId, loadPromise);
  return loadPromise;
}

export function useCloudFileUrl(rawUrl?: string | null): {
  url: string;
  loading: boolean;
  error: string | null;
} {
  const isCloud = isCloudFileUrl(rawUrl);
  const [url, setUrl] = useState<string>(() => (isCloud ? '' : rawUrl || ''));
  const [loading, setLoading] = useState<boolean>(isCloud);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!rawUrl) {
      setUrl('');
      setLoading(false);
      setError(null);
      return;
    }
    if (!isCloudFileUrl(rawUrl)) {
      setUrl(rawUrl);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    resolveCloudFileUrl(rawUrl)
      .then((resolved) => {
        if (!cancelled) {
          setUrl(resolved);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setUrl('');
          setError(err instanceof Error ? err.message : 'Unable to load cloud file.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [rawUrl]);

  return { url, loading, error };
}

export async function deleteCloudFileRecord(fileId: string): Promise<void> {
  if (!fileId || isQuotaExhausted()) return;
  try {
    const chunksSnap = await getDocs(collection(db, 'cloudFiles', fileId, 'chunks'));
    const refs = chunksSnap.docs.map((d) => d.ref);
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      refs.slice(i, i + 400).forEach((r) => batch.delete(r));
      await batch.commit();
    }
    const batch = writeBatch(db);
    batch.delete(doc(db, 'cloudFiles', fileId));
    await batch.commit();
    resolvedObjectUrlCache.delete(fileId);
    await removeCloudBlobFromCache(fileId);
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      markQuotaExhausted();
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, `cloudFiles/${fileId}`);
  }
}

export function subscribeCloudFilesStats(
  onStats: (stats: { totalFiles: number; totalBytes: number }) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'cloudFiles'),
    (snap) => {
      let totalBytes = 0;
      snap.docs.forEach((d) => {
        const bytes = Number(d.data()?.fileSizeBytes || 0);
        if (Number.isFinite(bytes)) totalBytes += bytes;
      });
      onStats({ totalFiles: snap.size, totalBytes });
    },
    () => {
      // Ignore stats error if user signed out
    }
  );
}
