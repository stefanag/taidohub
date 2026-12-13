import { registerSW } from 'virtual:pwa-register';

import { setInstallPrompt, setUpdateAvailable, type InstallPromptEvent } from '@/shared/lib/pwa';

/**
 * Registers the service worker (production builds only) and keeps the
 * browser's install prompt for the user menu. A new version never reloads by
 * itself: the app asks first, so a protocol in progress is not interrupted.
 */
export function registerServiceWorker(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    setInstallPrompt(event as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => setInstallPrompt(null));

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const update = registerSW({
    onNeedRefresh() {
      setUpdateAvailable(() => update(true));
    },
  });
}
