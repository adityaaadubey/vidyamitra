import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const metaEnv = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {};

const firebaseConfig = {
  apiKey: String(metaEnv.VITE_FIREBASE_API_KEY || ''),
  authDomain: String(metaEnv.VITE_FIREBASE_AUTH_DOMAIN || ''),
  projectId: String(metaEnv.VITE_FIREBASE_PROJECT_ID || ''),
  storageBucket: String(metaEnv.VITE_FIREBASE_STORAGE_BUCKET || ''),
  messagingSenderId: String(metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || ''),
  appId: String(metaEnv.VITE_FIREBASE_APP_ID || ''),
};

const firestoreDatabaseId = metaEnv.VITE_FIREBASE_DATABASE_ID
  ? String(metaEnv.VITE_FIREBASE_DATABASE_ID)
  : undefined;

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId
);

const app: FirebaseApp | null = isFirebaseConfigured
  ? initializeApp(firebaseConfig)
  : null;

export const db: Firestore | null = app
  ? firestoreDatabaseId
    ? getFirestore(app, firestoreDatabaseId)
    : getFirestore(app)
  : null;

export const auth: Auth | null = app ? getAuth(app) : null;
const googleProvider = isFirebaseConfigured ? new GoogleAuthProvider() : null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

/**
 * Logs non-PII Firestore diagnostic metadata and throws a clean error
 * without exposing user emails or provider tokens in error strings.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : 'firestore/unknown';

  if (metaEnv.DEV) {
    console.warn('[Firestore]', { code, operationType, path });
  }

  throw new Error(`Cloud sync failed (${operationType}). Working with local data.`);
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth || !googleProvider) {
    throw new Error('Firebase Google Sign-In is not configured in .env yet.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}
