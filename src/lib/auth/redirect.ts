// Redirect rules of the proxy (docs/app.md, B1c, L6). Pure, so that Vitest covers them.
// The proxy only steers navigation; RLS in the database is the enforcement.

import type { JwtPayload } from "@supabase/supabase-js";

export const SIGN_IN_PATH = "/sign-in";
export const HOME_PATH = "/";
export const PROBE_PATH = "/dev/probe";
export const CONFIRM_PATH = "/auth/confirm";
export const SET_PASSWORD_PATH = "/set-password";

function isUnder(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(base + "/");
}

// Paths an unauthenticated request may open. /auth/confirm, because an invitation link arrives without
// a session (L6). /dev/probe only outside production, because it must also run without a session (the
// anonymous case of C2); in production the page itself is notFound().
export function isPublicPath(pathname: string, isProduction: boolean): boolean {
  if (isUnder(pathname, SIGN_IN_PATH)) return true;
  if (isUnder(pathname, CONFIRM_PATH)) return true;
  if (!isProduction && isUnder(pathname, PROBE_PATH)) return true;
  return false;
}

// The path to redirect to, or null to let the request through. /set-password is not public: it needs
// the session that /auth/confirm opens.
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

// True when the session was opened by an email link: its `amr` holds the method `otp` (L6, R2 with
// GoTrue 2.197.0). Only such a session may set a password; it is not a page to change one.
export function isEmailLinkSession(amr: JwtPayload["amr"]): boolean {
  return (amr ?? []).some((entry) => (typeof entry === "string" ? entry : entry.method) === "otp");
}
