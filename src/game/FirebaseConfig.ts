export interface FirebaseRuntimeConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
}

export interface FirebaseViteEnv {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
  VITE_FIREBASE_MEASUREMENT_ID?: string;
}

function pick(envVal: string | undefined, fallback: string): string {
  const trimmed = typeof envVal === 'string' ? envVal.trim() : '';
  return trimmed.length > 0 ? trimmed : fallback;
}

/**
 * Resolves Firebase configuration for both AI Studio (firebase-applet-config.json)
 * and Vercel deployments (optional VITE_FIREBASE_* environment variable overrides).
 */
export function resolveFirebaseConfig(
  env: FirebaseViteEnv,
  fallback: FirebaseRuntimeConfig,
): FirebaseRuntimeConfig {
  return {
    apiKey: pick(env.VITE_FIREBASE_API_KEY, fallback.apiKey),
    authDomain: pick(env.VITE_FIREBASE_AUTH_DOMAIN, fallback.authDomain),
    projectId: pick(env.VITE_FIREBASE_PROJECT_ID, fallback.projectId),
    storageBucket: pick(env.VITE_FIREBASE_STORAGE_BUCKET, fallback.storageBucket),
    messagingSenderId: pick(env.VITE_FIREBASE_MESSAGING_SENDER_ID, fallback.messagingSenderId),
    appId: pick(env.VITE_FIREBASE_APP_ID, fallback.appId),
    firestoreDatabaseId: pick(env.VITE_FIREBASE_DATABASE_ID, fallback.firestoreDatabaseId),
    measurementId: pick(env.VITE_FIREBASE_MEASUREMENT_ID, fallback.measurementId || ''),
  };
}

export function formatFirebaseAuthError(error: unknown, currentHost: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    return `Domínio "${currentHost}" não autorizado no Firebase Auth. Adicione-o em Firebase Console → Authentication → Settings → Authorized Domains.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup de login bloqueado pelo navegador. Permita popups para entrar com Google.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return '';
  }
  return 'Não foi possível concluir o login Google agora. Seu progresso continua salvo localmente.';
}
