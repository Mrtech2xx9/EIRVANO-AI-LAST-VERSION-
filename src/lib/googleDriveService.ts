import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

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
  driveProvider.addScope('https://www.googleapis.com/auth/drive.file');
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
 * Extracts a streamable preview URL for any Google Drive link or file ID.
 * Returns https://drive.google.com/file/d/<fileId>/preview
 */
export function extractDriveEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  // Direct file ID check (alphanumeric, underscores, hyphens, 25-50 chars)
  if (/^[a-zA-Z0-9_-]{25,55}$/.test(trimmed)) {
    return `https://drive.google.com/file/d/${trimmed}/preview`;
  }

  // Matching drive.google.com URLs
  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('drive.google.com') || u.hostname.includes('docs.google.com')) {
      const pathMatch = u.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (pathMatch?.[1]) {
        return `https://drive.google.com/file/d/${pathMatch[1]}/preview`;
      }
      const idParam = u.searchParams.get('id');
      if (idParam) {
        return `https://drive.google.com/file/d/${idParam}/preview`;
      }
    }
  } catch {
    // Check regex fallback
    const match = trimmed.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
    if (match?.[1]) {
      return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
  }
  return null;
}

export function isDriveUrl(url?: string | null): boolean {
  return Boolean(extractDriveEmbedUrl(url));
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
 * Fully supports files 500 MB, 1 GB, 2 GB, up to Google Drive limits with chunked resumption.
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
      throw new Error('Google Drive authorization expired. Please click "Authorize Google Drive" and try again.');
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
      // Incomplete - resume next chunk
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
      // Complete!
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

  // 3. Make file accessible to anyone with the link so all students can view it
  try {
    await fetch(`https://www.googleapis.com/drive/v3/files/${driveFileId}/permissions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    });
  } catch (err) {
    console.warn('Note: Could not set public permission on Google Drive file:', err);
  }

  const streamPreviewUrl = `https://drive.google.com/file/d/${driveFileId}/preview`;

  return {
    fileId: driveFileId,
    fileName: driveFileName,
    fileSizeBytes: totalBytes,
    mimeType: file.type || 'video/mp4',
    fileUrl: streamPreviewUrl,
  };
}
