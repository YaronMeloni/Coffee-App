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
  return (await copyText(`${SHARE_TEXT} ${INSTALL_URL}`)) ? 'copied' : 'failed';
}

/** Web only: copies text to the clipboard. Returns false if the browser won't allow it. */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older and in-app browsers: copy from a hidden text field instead.
  }
  try {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    field.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  } catch {
    return false;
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

/**
 * On iPhone, is this Safari itself rather than Chrome, Firefox or an app's
 * built-in browser (Instagram, Facebook...)? Safari is the dependable way to
 * add a site to the Home Screen.
 */
export function inSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const otherBrowser =
    /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\/|YaBrowser|Instagram|FBAN|FBAV|LinkedInApp|Line\/|Snapchat|musical_ly|BytedanceWebview|Twitter/;
  return /Safari\//.test(ua) && /Version\//.test(ua) && !otherBrowser.test(ua);
}
