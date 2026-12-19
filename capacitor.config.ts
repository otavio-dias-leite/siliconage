import type { CapacitorConfig } from '@capacitor/cli';

// Alpha 1.0 — APK Android via Capacitor (build no GitHub Actions).
const config: CapacitorConfig = {
  appId: 'br.otavio.siliconage',
  appName: 'Silicon Age',
  webDir: 'dist',
  server: { androidScheme: 'https' },
};
export default config;
