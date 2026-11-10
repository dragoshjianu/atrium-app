// The feedback after an action of the board or of the approvals (docs/app.md, G3, J9, K7): `?done=<key>`, the end of
// the wait (`until=HH:MM`) and `mail=failed` after a notification, or `?error=<key>`. Pure, so that Vitest covers it;
// only the keys listed here are shown.

import { E, type ErrorKey } from "@/lib/validation/errors";
import { pickKey } from "@/lib/validation/fields";

export const DONE = ["accepted", "notified", "checkedIn", "checkedOut", "sentAway", "approved", "refused"] as const;
export type DoneKey = (typeof DONE)[number];

const ERRORS: Readonly<Record<string, ErrorKey>> = {
  noNotice: E.noNotice,
  noticeMissing: E.noticeMissing,
  noticeChanged: E.noticeChanged,
  idDocument: E.idDocument,
  waitEnded: E.waitEnded,
  waitRunning: E.waitRunning,
  arrivalState: E.arrivalState,
  notifyCount: E.notifyCount,
  participantFinal: E.participantFinal,
  forbidden: E.forbidden,
  invalid: E.invalid,
  generic: E.generic,
};

// The query of a redirect after a failed action; a key outside the list becomes the generic one.
export function errorQuery(key: ErrorKey): string {
  const name = key.slice("errors.".length);
  return `?error=${ERRORS[name] === key ? name : "generic"}`;
}

export type Feedback = { done: DoneKey | null; until: string | null; mailFailed: boolean; error: ErrorKey | null };

type Param = string | string[] | undefined;

export function readFeedback(params: { done?: Param; until?: Param; mail?: Param; error?: Param }): Feedback {
  const error = typeof params.error === "string" && Object.hasOwn(ERRORS, params.error) ? ERRORS[params.error] : null;
  const done = pickKey(params.done, DONE);
  const until = typeof params.until === "string" && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(params.until) ? params.until : null;
  return { done, until: done === "notified" ? until : null, mailFailed: done === "notified" && params.mail === "failed", error };
}
