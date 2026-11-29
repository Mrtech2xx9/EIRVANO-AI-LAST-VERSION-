import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
let dbInstance;
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}
export const db = dbInstance;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OWNER_EMAIL = 'mistertech9999999@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const QUOTA_EXHAUSTED_KEY = 'eirvano_quota_exhausted_until';
// Free daily Firestore write limit is 20,000 writes/day on the Spark plan.
// It resets daily at Midnight Pacific Time (00:00 PST = 08:00 UTC = 13:30 IST).
const KNOWN_EXHAUSTED_RESET_EPOCH = Date.parse('2026-11-29T08:05:00.000Z');

export function markQuotaExhausted(): void {
  try {
    if (typeof window === 'undefined') return;
    const now = new Date();
    const nextReset = new Date(now);
    nextReset.setUTCHours(8, 5, 0, 0); // 08:05 UTC (Pacific Midnight with 5m safety margin)
    if (nextReset.getTime() <= now.getTime()) {
      nextReset.setUTCDate(nextReset.getUTCDate() + 1);
    }
    const expiry = Math.max(nextReset.getTime(), KNOWN_EXHAUSTED_RESET_EPOCH);
    window.localStorage.setItem(QUOTA_EXHAUSTED_KEY, String(expiry));
    window.localStorage.setItem('eirvano_quota_exhausted', '1');
  } catch {
    // ignore
  }
}

export function isQuotaExhausted(): boolean {
  try {
    // If currently before known exhausted reset epoch, guard immediately
    if (Date.now() < KNOWN_EXHAUSTED_RESET_EPOCH) {
      return true;
    }
    if (typeof window === 'undefined') return false;
    const raw = window.localStorage.getItem(QUOTA_EXHAUSTED_KEY);
    if (raw) {
      const until = parseInt(raw, 10);
      if (!isNaN(until) && Date.now() < until) {
        return true;
      }
      window.localStorage.removeItem(QUOTA_EXHAUSTED_KEY);
      window.localStorage.removeItem('eirvano_quota_exhausted');
      return false;
    }
    return window.localStorage.getItem('eirvano_quota_exhausted') === '1';
  } catch {
    return false;
  }
}

export function isQuotaExhaustedError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
  const msg = error instanceof Error ? error.message : String(error);
  const isExhausted =
    code.includes('resource-exhausted') ||
    msg.includes('resource-exhausted') ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('Quota exceeded');
  if (isExhausted) {
    markQuotaExhausted();
  }
  return isExhausted;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return;
    }
  }
}

void testConnection();
