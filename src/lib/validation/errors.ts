// Database and auth errors as catalog keys under `errors` (docs/app.md, L3, L5, M1). Pure, so that
// Vitest covers them. Anything not listed gets the generic message.

import { V, type ValidationKey } from "./fields";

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
  visitRule: "errors.visitRule",
  typeRequires: "errors.typeRequires",
  visitCancelled: "errors.visitCancelled",
  visitCheckedIn: "errors.visitCheckedIn",
  participantArriving: "errors.participantArriving",
  participantFinal: "errors.participantFinal",
  participantsCount: "errors.participantsCount",
  noNotice: "errors.noNotice",
  noticeMissing: "errors.noticeMissing",
  noticeChanged: "errors.noticeChanged",
  noticeSame: "errors.noticeSame",
  idDocument: "errors.idDocument",
  waitEnded: "errors.waitEnded",
  waitRunning: "errors.waitRunning",
  arrivalState: "errors.arrivalState",
  notifyCount: "errors.notifyCount",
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

// A visit write (create_visit, add_visit_participant and the updates of visits and visit_participants; docs/app.md,
// X6): the error on a field of the form, or on the form, or in a dialog. The 23514 of the triggers of units 6 and 10
// are matched by their exact text, which the pgTAP tests pin with throws_ok; the Y8 message lists the missing fields
// in a fixed order (email, phone, company, vehicle_plate). Any other 23514 is the generic rule of a visit.
export type VisitError = { field: string | null; key: ErrorKey | ValidationKey; missing: string[] };

const REQUIRES = "the visit type requires: ";

const VISIT_RULES: ReadonlyMap<string, { field: string | null; key: ErrorKey | ValidationKey }> = new Map([
  ["a visit cannot start before today at its site", { field: "startDate", key: V.startPast }],
  ["an inactive visit type cannot be used", { field: "visitTypeId", key: V.typeInactive }],
  ["an expected participant lacks a field the new visit type requires", { field: "visitTypeId", key: V.typeParticipants }],
  ["the dates of a visit must keep every arrival within them", { field: "endDate", key: V.datesArrivals }],
  ["the host of a visit must be a host of its site", { field: "hostUserId", key: V.hostNotOnSite }],
  ["a visit with a participant checked in cannot be cancelled", { field: null, key: E.visitCheckedIn }],
  ["a participant with an arrival in progress cannot be cancelled", { field: null, key: E.participantArriving }],
  ["only an expected participant of an active visit can change", { field: null, key: E.participantFinal }],
  ["a cancelled visit cannot change", { field: null, key: E.visitCancelled }],
  ["a cancelled visit takes no participant", { field: null, key: E.visitCancelled }],
]);

export function visitErrorKey(code: string | null | undefined, message: string | null | undefined): VisitError {
  const text = message ?? "";
  if (code === "23505") {
    // Y11: the same visitor is already on the visit, also when cancelled.
    return { field: "email", key: V.participantTaken, missing: [] };
  }
  if (code === "23514") {
    if (text.startsWith(REQUIRES)) {
      return { field: null, key: E.typeRequires, missing: text.slice(REQUIRES.length).split(", ") };
    }
    const rule = VISIT_RULES.get(text);
    return rule === undefined ? { field: null, key: E.visitRule, missing: [] } : { ...rule, missing: [] };
  }
  return { field: null, key: sqlstateKey(code), missing: [] };
}

// An arrival write (accept_privacy_notice, notify_host, the status updates of visit_arrivals, participant_refusals and
// a new version of the privacy notice; docs/app.md, J4 to J7, J10 to J12, K7): the 23514 of the triggers of units 6
// and 11 are matched by their exact text, which the pgTAP tests pin with throws_ok. Any other 23514 is a transition
// the state of the arrival does not allow.
const ARRIVAL_RULES: ReadonlyMap<string, ErrorKey> = new Map([
  ["the client has no privacy notice", E.noNotice],
  ["the visitor has not accepted the current privacy notice", E.noticeMissing],
  ["the notice accepted is not the current version", E.noticeChanged],
  ["the notice is the same as the current version", E.noticeSame],
  ["the visit type requires an identity document entered today", E.idDocument],
  ["the waiting period has ended", E.waitEnded],
  ["the waiting period has not ended", E.waitRunning],
  ["the participant is no longer expected or the visit is cancelled", E.participantFinal],
  ["only an expected participant of an active visit accepts the notice, on a day of the visit", E.participantFinal],
  ["the host is notified for 1 to 20 distinct participants", E.notifyCount],
]);

export function arrivalErrorKey(code: string | null | undefined, message: string | null | undefined): ErrorKey {
  const rule = ARRIVAL_RULES.get(message ?? "");
  if (rule !== undefined) return rule;
  if (code === "23514") return E.arrivalState;
  return sqlstateKey(code);
}
