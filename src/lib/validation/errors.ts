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
  inUse: "errors.inUse",
  outOfRange: "errors.outOfRange",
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

// The delete of a catalog entry that a visit or a refusal uses: the RESTRICT foreign keys give 23503 (U5).
export function deleteErrorKey(code: string | null | undefined): ErrorKey {
  return code === "23503" ? E.inUse : sqlstateKey(code);
}

// A settings write: 23514 comes from the CHECKs and the shorten-only trigger of unit 4, not from N1 or N2 (U7, U8).
export function settingsErrorKey(code: string | null | undefined): ErrorKey {
  return code === "23514" ? E.outOfRange : sqlstateKey(code);
}

// A switch of a module or a feature (set_client_module_active, set_client_feature_active; docs/app.md, W8, W11):
// 23514 is the mandatory Visitors, which has no button, not N1 or N2.
export function switchErrorKey(code: string | null | undefined): ErrorKey {
  return code === "23514" ? E.invalid : sqlstateKey(code);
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
