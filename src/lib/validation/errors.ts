// Database and auth errors as catalog keys under `errors` (docs/app.md, L3, L5, M1). Pure, so that
// Vitest covers them. Anything not listed gets the generic message.

export const E = {
  generic: "errors.generic",
  invariant: "errors.invariant",
  forbidden: "errors.forbidden",
  duplicate: "errors.duplicate",
  invalid: "errors.invalid",
  reference: "errors.reference",
  notFound: "errors.notFound",
  cannotInvite: "errors.cannotInvite",
  passwordRejected: "errors.passwordRejected",
} as const;

export type ErrorKey = (typeof E)[keyof typeof E];

const SQLSTATE: ReadonlyMap<string, ErrorKey> = new Map([
  ["23514", E.invariant], // N1, N2: a client keeps a client-admin; an account belongs to a site
  ["42501", E.forbidden], // RLS or a missing grant
  ["23505", E.duplicate],
  ["22023", E.invalid], // site roles need a site
  ["23503", E.reference],
]);

export function sqlstateKey(code: string | null | undefined): ErrorKey {
  return SQLSTATE.get(code ?? "") ?? E.generic;
}

// An invitation GoTrue refuses because the address has a confirmed account (422 `email_exists`), or
// one it re-sent to an account that already existed (M1), gets one generic message (E3).
export function inviteErrorKey(code: string | null | undefined): ErrorKey {
  return code === "email_exists" ? E.cannotInvite : E.generic;
}

// A password GoTrue refuses (422 `weak_password`, B1b) gets its own message.
export function passwordErrorKey(code: string | null | undefined): ErrorKey {
  return code === "weak_password" ? E.passwordRejected : E.generic;
}
