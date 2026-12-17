import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** Chrome's install offer. Safari never sends one: on iPhone, only the person can add a site to the Home Screen. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export interface InstallPromptState {
  /** The browser will show its own Install dialog if asked (Chrome and Edge, mostly on Android). */
  canInstall: boolean;
  /** Installed from this page a moment ago. */
  justInstalled: boolean;
}

let offer: BeforeInstallPromptEvent | null = null;
let state: InstallPromptState = { canInstall: false, justInstalled: false };
const listeners = new Set<() => void>();

function update(next: Partial<InstallPromptState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => state;

/**
 * Web only: hold on to the browser's install offer so an Install button can show
 * it later. The browser can send it before any screen is on, so this runs at startup.
 */
export function captureInstallPrompt() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep Chrome's own pop-up out of the way; the app offers the button itself.
    event.preventDefault();
    offer = event as BeforeInstallPromptEvent;
    update({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    update({ canInstall: false, justInstalled: true });
  });
}

/** Shows the browser's Install dialog, if it offered one. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const current = offer;
  if (!current) return 'unavailable';
  // An offer can be shown only once. The browser sends a new one if it's dismissed.
  offer = null;
  update({ canInstall: false });
  try {
    await current.prompt();
    const { outcome } = await current.userChoice;
    if (outcome === 'accepted') update({ justInstalled: true });
    return outcome;
  } catch {
    return 'unavailable';
  }
}

export function useInstallPrompt(): InstallPromptState {
  return useSyncExternalStore(subscribe, read, read);
}
