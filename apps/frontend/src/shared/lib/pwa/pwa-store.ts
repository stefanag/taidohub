import { useSyncExternalStore } from 'react';

/**
 * The installable app's state, shared between the code that registers the
 * service worker (app/pwa) and the UI that offers to install or reload:
 * - a new version that is waiting, and the function that activates it;
 * - the browser's install prompt, where the browser has one (Chrome, Edge,
 *   Android); Safari has none and is pointed to the help article instead.
 * See docs/superpowers/plans/2026-12-13-installable-app-and-offline-protocols.md.
 */

/** The `beforeinstallprompt` event; not in the DOM types. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  update: (() => Promise<void>) | null;
  installPrompt: InstallPromptEvent | null;
}

let state: PwaState = { update: null, installPrompt: null };
const listeners = new Set<() => void>();

function set(next: Partial<PwaState>): void {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setUpdateAvailable(apply: () => Promise<void>): void {
  set({ update: apply });
}

export function setInstallPrompt(event: InstallPromptEvent | null): void {
  set({ installPrompt: event });
}

/** A waiting new version: `apply` reloads into it. `null` when there is none. */
export function useAppUpdate(): (() => Promise<void>) | null {
  return useSyncExternalStore(subscribe, () => state.update);
}

/** The browser's install prompt, or `null` where it has none or it was used. */
export function useInstallPrompt(): InstallPromptEvent | null {
  return useSyncExternalStore(subscribe, () => state.installPrompt);
}

/** The app runs installed, in its own window. */
export function isInstalled(): boolean {
  return (
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
