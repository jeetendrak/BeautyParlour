import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const EXPECTED_PROJECT_ID = 'beautyparlour-007';

const required = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

const env = import.meta.env as Record<string, string | undefined>;

export function isFirebaseConfigured(): boolean {
  return required.every((key) => Boolean(env[key])) &&
    env.VITE_FIREBASE_PROJECT_ID === EXPECTED_PROJECT_ID;
}

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} {
  if (!required.every((key) => Boolean(env[key]))) {
    throw new Error(
      'Firebase configuration is incomplete. Check your local .env file.',
    );
  }

  if (env.VITE_FIREBASE_PROJECT_ID !== EXPECTED_PROJECT_ID) {
    throw new Error(
      `Incorrect Firebase project. Expected ${EXPECTED_PROJECT_ID}.`,
    );
  }

  const app = getApps()[0] ?? initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  });

  if (app.options.projectId !== EXPECTED_PROJECT_ID) {
    throw new Error('Firebase app is connected to an unexpected project.');
  }

  return {
    app,
    auth: getAuth(app),
    db: getFirestore(app),
  };
}
