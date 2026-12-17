/** True when an error means "no connection" rather than a real failure. */
export function isOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && 'onLine' in navigator && navigator.onLine === false) return true;
  const message = errorText(error).toLowerCase();
  return (
    message.includes('failed to fetch') ||
    message.includes('network request failed') ||
    message.includes('networkerror') ||
    message.includes('load failed') ||
    message.includes('internet connection')
  );
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) return String(error.message);
  return String(error);
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return undefined;
}

/** Turns a Supabase error into a sentence a person can act on. */
export function friendlyError(error: unknown): string {
  if (isOfflineError(error)) return 'No internet connection. Try again when you’re online.';
  const code = errorCode(error);
  const message = errorText(error);
  switch (code) {
    case 'invalid_credentials':
      return 'That email and password don’t match.';
    case 'user_already_exists':
    case 'email_exists':
      return 'There’s already an account with this email. Sign in instead.';
    case 'weak_password':
      return 'Choose a longer password: at least 6 characters.';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'That email address doesn’t look right.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Too many attempts. Wait a minute, then try again.';
    case 'email_not_confirmed':
      return 'This account is waiting for email confirmation. In Supabase, turn off “Confirm email” (Authentication → Sign In / Providers → Email), then try again.';
    case 'signup_disabled':
    case 'email_provider_disabled':
      return 'New accounts are turned off for this app.';
  }
  if (/already registered/i.test(message)) return 'There’s already an account with this email. Sign in instead.';
  if (/invalid login credentials/i.test(message)) return 'That email and password don’t match.';
  if (/password should be/i.test(message)) return 'Choose a longer password: at least 6 characters.';
  return message || 'Something went wrong. Please try again.';
}
