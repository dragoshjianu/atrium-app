// Redirect rules of the proxy (docs/app.md, B1c). Pure, so that Vitest covers them.
// The proxy only steers navigation; RLS in the database is the enforcement.

export const SIGN_IN_PATH = "/sign-in";
export const HOME_PATH = "/";
export const PROBE_PATH = "/dev/probe";

function isUnder(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(base + "/");
}

// Paths an unauthenticated request may open. /dev/probe only outside production, because it must
// also run without a session (the anonymous case of C2); in production the page itself is notFound().
export function isPublicPath(pathname: string, isProduction: boolean): boolean {
  if (isUnder(pathname, SIGN_IN_PATH)) return true;
  if (!isProduction && isUnder(pathname, PROBE_PATH)) return true;
  return false;
}

// The path to redirect to, or null to let the request through.
export function accessRedirect(
  pathname: string,
  signedIn: boolean,
  isProduction: boolean,
): string | null {
  if (signedIn) {
    return isUnder(pathname, SIGN_IN_PATH) ? HOME_PATH : null;
  }
  return isPublicPath(pathname, isProduction) ? null : SIGN_IN_PATH;
}
