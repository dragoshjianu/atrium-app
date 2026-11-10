// The return URL after sign-in (docs/app.md, J13). Pure, so that Vitest covers it. The target page applies its own
// access (a 404 for another actor), so `next` only steers navigation.

import { HOME_PATH, SIGN_IN_PATH } from "./redirect";

export const NEXT_MAX = 512;

const CONTROL = /[\u0000-\u001f\u007f]/;

// A path of the same origin, or `/`: one leading `/`, no `//` and no backslash anywhere, no control character, at
// most 512 characters, and not /sign-in or a path under it.
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > NEXT_MAX) return HOME_PATH;
  if (!value.startsWith("/") || value.includes("//") || value.includes("\\") || CONTROL.test(value)) return HOME_PATH;
  const path = value.split(/[?#]/, 1)[0];
  if (path === SIGN_IN_PATH || path.startsWith(SIGN_IN_PATH + "/")) return HOME_PATH;
  return value;
}

// The query of the redirect to /sign-in for a request without a session: `?next=<path and query>`, or nothing for
// the home page and for a path safeNext refuses.
export function signInQuery(pathname: string, search: string): string {
  const next = pathname + search;
  if (pathname === HOME_PATH || safeNext(next) === HOME_PATH) return "";
  return `?next=${encodeURIComponent(next)}`;
}

// The sign-in page after a failed attempt keeps the return URL.
export function signInErrorPath(error: string, next: string): string {
  return next === HOME_PATH ? `${SIGN_IN_PATH}?error=${error}` : `${SIGN_IN_PATH}?error=${error}&next=${encodeURIComponent(next)}`;
}
