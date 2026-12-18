import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFirebaseAuthError,
  resolveFirebaseConfig,
  type FirebaseRuntimeConfig,
} from './FirebaseConfig';

const FALLBACK: FirebaseRuntimeConfig = {
  projectId: 'qualified-augury-b3x0l',
  appId: '1:359420668372:web:785e89780e5d413aed0e41',
  apiKey: 'fallback-api-key',
  authDomain: 'qualified-augury-b3x0l.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-e2b2308e-d63e-4afa-87bd-92985fbfb953',
  storageBucket: 'qualified-augury-b3x0l.firebasestorage.app',
  messagingSenderId: '359420668372',
  measurementId: '',
};

test('resolveFirebaseConfig uses fallback applet config when Vercel env vars are absent', () => {
  const cfg = resolveFirebaseConfig({}, FALLBACK);
  assert.equal(cfg.projectId, FALLBACK.projectId);
  assert.equal(cfg.firestoreDatabaseId, FALLBACK.firestoreDatabaseId);
  assert.equal(cfg.apiKey, FALLBACK.apiKey);
});

test('resolveFirebaseConfig applies Vercel VITE_FIREBASE_* overrides cleanly', () => {
  const cfg = resolveFirebaseConfig(
    {
      VITE_FIREBASE_PROJECT_ID: 'silicon-age-prod',
      VITE_FIREBASE_API_KEY: 'vercel-public-key',
      VITE_FIREBASE_DATABASE_ID: 'prod-db',
      VITE_FIREBASE_AUTH_DOMAIN: '   ',
    },
    FALLBACK,
  );
  assert.equal(cfg.projectId, 'silicon-age-prod');
  assert.equal(cfg.apiKey, 'vercel-public-key');
  assert.equal(cfg.firestoreDatabaseId, 'prod-db');
  // Whitespace-only env var falls back cleanly
  assert.equal(cfg.authDomain, FALLBACK.authDomain);
});

test('formatFirebaseAuthError gives actionable Vercel Authorized Domains guidance', () => {
  const msg = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'silicon-age.vercel.app',
  );
  assert.match(msg, /silicon-age\.vercel\.app/);
  assert.match(msg, /Authorized Domains/);

  assert.equal(formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' }, 'localhost'), '');
});
