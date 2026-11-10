// A new version of the privacy notice of a client (docs/app.md, J1, J3, K9). Pure, so that Vitest covers it.

import { z } from "zod";

import { V } from "./fields";
import { NOTICE_MAX } from "./limits";

// The text as stored: the line breaks of a textarea (CRLF) as LF, without blank space at its ends. Not blank, at most
// 20000 characters (J1); a text equal to the current version is refused, here and by the database.
export function noticeBody(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}

export function noticeSchema(current: string | null) {
  return z
    .string()
    .min(1, { error: V.required })
    .max(NOTICE_MAX, { error: V.tooLong })
    .refine((body) => body !== current, { error: V.noticeSame });
}
