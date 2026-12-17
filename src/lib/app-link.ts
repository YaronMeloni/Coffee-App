import { Platform, Share } from 'react-native';

/** Where Dialed is hosted (the Vercel production address). */
export const APP_URL = 'https://coffee-app-eta-ten.vercel.app';
/** The step-by-step install guide: the link to send friends. */
export const INSTALL_URL = `${APP_URL}/install`;
export const APP_HOST = APP_URL.replace(/^https?:\/\//, '');

const SHARE_TEXT =
  'Try Dialed, my coffee journal ☕ Open this link on your phone and follow the steps to add it to your Home Screen:';

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Opens the share sheet with the install link. Browsers without one get it copied instead. */
export async function shareApp(): Promise<ShareResult> {
  if (Platform.OS !== 'web') {
    const result = await Share.share({ message: `${SHARE_TEXT} ${INSTALL_URL}` });
    return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
  }
  if (typeof navigator === 'undefined') return 'failed';
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Dialed', text: SHARE_TEXT, url: INSTALL_URL });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(`${SHARE_TEXT} ${INSTALL_URL}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export type PhoneKind = 'ios' | 'android' | 'other';

/**
 * Is this the installed app, and on what kind of phone? The native app and a
 * Home Screen web app count as installed; a browser tab does not.
 */
export function installContext(): { installed: boolean; phone: PhoneKind } {
  if (Platform.OS === 'ios' || Platform.OS === 'android') return { installed: true, phone: Platform.OS };
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return { installed: false, phone: 'other' };
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support gives it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installed =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return { installed, phone: ios ? 'ios' : android ? 'android' : 'other' };
}
