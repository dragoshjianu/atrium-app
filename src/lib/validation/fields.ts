// Shared field rules and form helpers (docs/app.md, E11, L3). zod messages are catalog keys under
// `validation`, translated in the Server Action (C3). Pure, so that Vitest covers them.

import { z } from "zod";

import { EMAIL_MAX } from "./limits";

export const V = {
  required: "validation.required",
  tooLong: "validation.tooLong",
  email: "validation.email",
  invalid: "validation.invalid",
  passwordTooShort: "validation.passwordTooShort",
  passwordTooLong: "validation.passwordTooLong",
  passwordMismatch: "validation.passwordMismatch",
  timeZone: "validation.timeZone",
  sameEmail: "validation.sameEmail",
  siteRequired: "validation.siteRequired",
  roleRequired: "validation.roleRequired",
  rolesNeedSite: "validation.rolesNeedSite",
  code: "validation.code",
  codeTaken: "validation.codeTaken",
  time: "validation.time",
  workingHours: "validation.workingHours",
  workingHoursPair: "validation.workingHoursPair",
  waitMinutes: "validation.waitMinutes",
  retention: "validation.retention",
  retentionAboveClient: "validation.retentionAboveClient",
  date: "validation.date",
  dateOrder: "validation.dateOrder",
  startPast: "validation.startPast",
  visitTimesPair: "validation.visitTimesPair",
  visitTimesOrder: "validation.visitTimesOrder",
  sameParticipant: "validation.sameParticipant",
  typeRequires: "validation.typeRequires",
  participantTaken: "validation.participantTaken",
  typeInactive: "validation.typeInactive",
  typeParticipants: "validation.typeParticipants",
  datesArrivals: "validation.datesArrivals",
  hostNotOnSite: "validation.hostNotOnSite",
  noticeSame: "validation.noticeSame",
} as const;

export type ValidationKey = (typeof V)[keyof typeof V];

const KEYS: ReadonlySet<string> = new Set(Object.values(V));

// What a Server Action returns to its form through useActionState (L3): translated messages per field,
// one message for the form, and the submitted text values to fill the form again.
export type FormState = {
  errors: Record<string, string>;
  message: string | null;
  values: Record<string, string>;
} | null;


// A trimmed, non-blank text (N5: names, addresses and display names are not blank).
export function requiredText(max: number) {
  return z
    .string({ error: V.required })
    .trim()
    .min(1, { error: V.required })
    .max(max, { error: V.tooLong });
}

// An email address, trimmed and in lower case.
export const emailAddress = z
  .string({ error: V.required })
  .trim()
  .min(1, { error: V.required })
  .max(EMAIL_MAX, { error: V.tooLong })
  .toLowerCase()
  .pipe(z.email({ error: V.email }));

// The id of a row: any 8-4-4-4-12 hex value, as PostgreSQL's uuid accepts it. z.uuid() would refuse the seed ids
// (prefix 5eed0000-), which are not RFC 9562 UUIDs.
export const rowId = z.guid({ error: V.invalid });

// A checkbox as a form submits it: "on" when checked; formValues gives "" when it is not.
export const checkbox = z.enum(["", "on"], { error: V.invalid }).transform((value) => value === "on");

// The first message of each field, as a catalog key; a message outside the set becomes `invalid`.
export function fieldErrors(error: z.ZodError): Record<string, ValidationKey> {
  const errors: Record<string, ValidationKey> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "");
    if (field in errors) continue;
    errors[field] = KEYS.has(issue.message) ? (issue.message as ValidationKey) : V.invalid;
  }
  return errors;
}

// The text fields of a form as submitted, to fill the form again after an error. Never passwords.
export function formValues(formData: FormData, fields: readonly string[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of fields) {
    const value = formData.get(field);
    values[field] = typeof value === "string" ? value : "";
  }
  return values;
}

// A search parameter accepted only from a fixed set (L3: `?done=<key>`).
export function pickKey<K extends string>(
  value: string | string[] | undefined,
  allowed: readonly K[],
): K | null {
  return allowed.find((key) => key === value) ?? null;
}

// A page number from `?page=`: a positive integer, 1 otherwise (L9).
export function pageNumber(value: string | string[] | undefined): number {
  return typeof value === "string" && /^[1-9][0-9]{0,5}$/.test(value) ? Number(value) : 1;
}
