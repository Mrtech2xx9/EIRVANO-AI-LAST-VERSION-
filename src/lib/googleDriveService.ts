import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive'] as const;

let cachedDriveAccessToken: string | null = null;

export function setDriveAccessToken(token: string | null): void {
  cachedDriveAccessToken = token;
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function hasDriveAuthorization(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export async function requestDriveAuthorization(): Promise<string> {
  const driveProvider = new GoogleAuthProvider();
  DRIVE_SCOPES.forEach((scope) => driveProvider.addScope(scope));
  driveProvider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, driveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error('Google Drive authorization was cancelled or no access token was returned.');
  }
  cachedDriveAccessToken = token;
  return token;
}

export async function ensureDriveAccessToken(): Promise<string> {
  if (cachedDriveAccessToken) return cachedDriveAccessToken;
  return requestDriveAuthorization();
}

/**
 * Extracts the Google Drive file ID from a URL or bare file ID string.
 */
export function extractDriveFileId(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{25,55}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('drive.google.com') || u.hostname.includes('docs.google.com')) {
      const pathMatch = u.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (pathMatch?.[1]) return pathMatch[1];
      const docPathMatch = u.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (docPathMatch?.[1]) return docPathMatch[1];
      const idParam = u.searchParams.get('id');
      if (idParam) return idParam;
    }
  } catch {
    const match = trimmed.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
    if (match?.[1]) return match[1];
  }
  return null;
}

/**
 * Extracts a streamable preview URL for any Google Drive link or file ID.
 * Returns https://drive.google.com/file/d/<fileId>/preview
 */
export function extractDriveEmbedUrl(url?: string | null): string | null {
  const fileId = extractDriveFileId(url);
  return fileId ? `https://drive.google.com/file/d/${fileId}/preview` : null;
}

export function extractDriveDownloadUrl(url?: string | null): string | null {
  const fileId = extractDriveFileId(url);
  return fileId ? `https://drive.google.com/uc?export=download&id=${fileId}` : null;
}

export function extractDriveViewUrl(url?: string | null): string | null {
  const fileId = extractDriveFileId(url);
  return fileId ? `https://drive.google.com/file/d/${fileId}/view` : null;
}

export function isDriveUrl(url?: string | null): boolean {
  return Boolean(extractDriveFileId(url));
}

/**
 * Automatically sets "Anyone with the link (reader)" permission on a Google Drive file
 * so students can open PDFs and videos immediately without triggering "Request access" emails.
 */
export async function makeDriveFilePublic(
  fileIdOrUrl: string,
  accessToken?: string
): Promise<{ success: boolean; fileId: string; error?: string }> {
  const fileId = extractDriveFileId(fileIdOrUrl);
  if (!fileId) {
    return { success: false, fileId: '', error: 'Invalid Google Drive file ID or link.' };
  }

  let token = accessToken;
  if (!token) {
    token = await ensureDriveAccessToken();
  }

  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?supportsAllDrives=true`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone',
        }),
      }
    );

    if (res.ok) {
      return { success: true, fileId };
    }

    if (res.status === 401) {
      cachedDriveAccessToken = null;
      return {
        success: false,
        fileId,
        error: 'Google Drive session expired. Please reconnect Google Drive and try again.',
      };
    }

    const errText = await res.text();
    return {
      success: false,
      fileId,
      error: `Drive permission error (${res.status}): ${errText.slice(0, 160)}`,
    };
  } catch (err) {
    return {
      success: false,
      fileId,
      error: err instanceof Error ? err.message : 'Failed to update Google Drive sharing permission.',
    };
  }
}

export async function makeMultipleDriveFilesPublic(
  items: Array<{ id: string; title: string; fileUrl: string }>,
  onProgress?: (done: number, total: number) => void
): Promise<{ updatedCount: number; failedCount: number; errors: string[] }> {
  const token = await ensureDriveAccessToken();
  const seenFileIds = new Set<string>();
  const targets: Array<{ title: string; fileId: string }> = [];

  for (const item of items) {
    const fid = extractDriveFileId(item.fileUrl);
    if (fid && !seenFileIds.has(fid)) {
      seenFileIds.add(fid);
      targets.push({ title: item.title, fileId: fid });
    }
  }

  let updatedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < targets.length; i += 1) {
    const target = targets[i];
    const res = await makeDriveFilePublic(target.fileId, token);
    if (res.success) {
      updatedCount += 1;
    } else {
      failedCount += 1;
      if (res.error) errors.push(`${target.title}: ${res.error}`);
    }
    onProgress?.(i + 1, targets.length);
  }

  return { updatedCount, failedCount, errors };
}

export interface DriveUploadProgress {
  bytesUploaded: number;
  totalBytes: number;
  percent: number;
  speedMbPerSec: number;
  remainingSeconds: number;
}

export interface DriveUploadResult {
  fileId: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  fileUrl: string;
  webContentLink?: string;
}

/**
 * Direct Resumable Upload directly from browser to Google Drive Cloud.
 * Automatically sets public reader sharing so all students can view immediately.
 */
export async function uploadLargeVideoToGoogleDrive({
  file,
  onProgress,
  accessToken,
  title,
  description,
}: {
  file: File;
  onProgress?: (progress: DriveUploadProgress) => void;
  accessToken?: string;
  title?: string;
  description?: string;
}): Promise<DriveUploadResult> {
  const token = accessToken || (await ensureDriveAccessToken());

  // 1. Initiate Resumable Upload session
  const metadata = {
    name: title || file.name,
    mimeType: file.type || 'application/octet-stream',
    description: description || 'EIRVANO AI Study Material',
  };

  const initRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': file.type || 'application/octet-stream',
      'X-Upload-Content-Length': String(file.size),
    },
    body: JSON.stringify(metadata),
  });

  if (!initRes.ok) {
    if (initRes.status === 401) {
      cachedDriveAccessToken = null;
      throw new Error('Google Drive authorization expired. Please click "Connect Google Drive" and try again.');
    }
    const errText = await initRes.text();
    throw new Error(`Failed to initiate Google Drive upload (${initRes.status}): ${errText}`);
  }

  const sessionUri = initRes.headers.get('Location');
  if (!sessionUri) {
    throw new Error('Google Drive did not return a resumable upload session URI.');
  }

  // 2. Upload in chunk sizes that are multiples of 256 KB (using 4 MB chunks)
  const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB
  const totalBytes = file.size;
  let bytesUploaded = 0;
  const startTime = Date.now();

  let driveFileId = '';
  let driveFileName = file.name;

  while (bytesUploaded < totalBytes) {
    const chunkEnd = Math.min(bytesUploaded + CHUNK_SIZE, totalBytes);
    const chunkBlob = file.slice(bytesUploaded, chunkEnd);
    const contentRange = `bytes ${bytesUploaded}-${chunkEnd - 1}/${totalBytes}`;

    const chunkRes = await fetch(sessionUri, {
      method: 'PUT',
      headers: {
        'Content-Range': contentRange,
      },
      body: chunkBlob,
    });

    if (chunkRes.status === 308) {
      bytesUploaded = chunkEnd;
      const elapsedSec = (Date.now() - startTime) / 1000;
      const speedMbPerSec = elapsedSec > 0 ? (bytesUploaded / (1024 * 1024)) / elapsedSec : 0;
      const remainingBytes = totalBytes - bytesUploaded;
      const remainingSeconds = speedMbPerSec > 0 ? Math.round(remainingBytes / (speedMbPerSec * 1024 * 1024)) : 0;

      onProgress?.({
        bytesUploaded,
        totalBytes,
        percent: Math.min(99, Math.round((bytesUploaded / totalBytes) * 100)),
        speedMbPerSec: Number(speedMbPerSec.toFixed(2)),
        remainingSeconds,
      });
    } else if (chunkRes.status === 200 || chunkRes.status === 201) {
      bytesUploaded = totalBytes;
      const data = (await chunkRes.json()) as { id: string; name?: string };
      driveFileId = data.id;
      if (data.name) driveFileName = data.name;

      onProgress?.({
        bytesUploaded: totalBytes,
        totalBytes,
        percent: 100,
        speedMbPerSec: 0,
        remainingSeconds: 0,
      });
      break;
    } else {
      const errText = await chunkRes.text();
      throw new Error(`Google Drive upload failed at byte ${bytesUploaded} (${chunkRes.status}): ${errText}`);
    }
  }

  if (!driveFileId) {
    throw new Error('Google Drive upload finished without a valid file ID.');
  }

  // 3. Automatically make file accessible to anyone with the link so all students can view immediately
  const shareRes = await makeDriveFilePublic(driveFileId, token);
  if (!shareRes.success) {
    console.warn('Note: Could not set public permission on uploaded Google Drive file:', shareRes.error);
  }

  const streamPreviewUrl = `https://drive.google.com/file/d/${driveFileId}/preview`;

  return {
    fileId: driveFileId,
    fileName: driveFileName,
    fileSizeBytes: totalBytes,
    mimeType: file.type || 'application/octet-stream',
    fileUrl: streamPreviewUrl,
  };
}
