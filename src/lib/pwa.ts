import { Platform } from 'react-native';

/**
 * Web only: register the offline service worker (written to dist/sw.js by
 * scripts/build-service-worker.mjs) so the home-screen app opens without a
 * connection, and ask the browser to keep this app's saved data.
 * Skipped in development, where there is no sw.js.
 */
export function registerServiceWorker() {
  if (Platform.OS !== 'web' || __DEV__) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
    navigator.storage?.persist?.().catch(() => {});
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
