/**
 * Where to send a link that matches no screen. Shared links often pick up a stray
 * character on the end ("…/install." or "…/install)"), so anything that starts with
 * "install" still opens the install guide, and everything else opens the app.
 */
export function strayPathTarget(pathname: string): '/install' | '/' {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // Keep the raw path if it isn't valid percent-encoding.
  }
  const first = path.replace(/^[\s/]+/, '').toLowerCase();
  return first.startsWith('install') ? '/install' : '/';
}
