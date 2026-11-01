// The visit forms of step 6a (docs/app.md, Y10, X5): the visit fields, the participant rows and the checks the server
// can make before the RPCs, so that an error lands on its row and field. Pure, so that Vitest covers them; the
// database stays the guard (Y8, Y9, Z6).

import { z } from "zod";

import { emailAddress, requiredText, rowId, V, type ValidationKey } from "./fields";
import { NAME_MAX, PARTICIPANTS_MAX, PHONE_MAX, PLATE_MAX, PURPOSE_MAX } from "./limits";

const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// A calendar date as an <input type="date"> sends it, YYYY-MM-DD, and a real day.
const date = z
  .string({ error: V.date })
  .trim()
  .refine((value) => DATE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value), {
    error: V.date,
  });

// An optional time, HH:MM on 24 hours.
const optionalTime = z
  .string()
  .trim()
  .refine((value) => value === "" || TIME.test(value), { error: V.time });

const optionalText = (max: number) => z.string().trim().max(max, { error: V.tooLong });

export const VISIT_FIELDS = ["hostUserId", "visitTypeId", "purpose", "startDate", "endDate", "startTime", "endTime"] as const;

// The visit fields of the create and edit forms (Y10): a range of days, times both or neither with the end after
// the start, a purpose of at most 500 characters.
export const visitSchema = z
  .object({
    hostUserId: z.string().trim().min(1, { error: V.required }).pipe(rowId),
    visitTypeId: z.string().trim().min(1, { error: V.required }).pipe(rowId),
    purpose: requiredText(PURPOSE_MAX),
    startDate: date,
    endDate: date,
    startTime: optionalTime,
    endTime: optionalTime,
  })
  .superRefine((value, ctx) => {
    if (value.endDate < value.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: V.dateOrder });
    }
    if ((value.startTime === "") !== (value.endTime === "")) {
      ctx.addIssue({ code: "custom", path: [value.startTime === "" ? "startTime" : "endTime"], message: V.visitTimesPair });
    } else if (value.startTime !== "" && value.endTime <= value.startTime) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: V.visitTimesOrder });
    }
  });

export type VisitFields = z.infer<typeof visitSchema>;

// One participant row (Y10): an optional email, both names, and the optional company, phone and vehicle plate.
export const participantSchema = z.object({
  email: z.string().trim().pipe(z.literal("").or(emailAddress)),
  first_name: requiredText(NAME_MAX),
  last_name: requiredText(NAME_MAX),
  company_name: optionalText(NAME_MAX),
  phone: optionalText(PHONE_MAX),
  vehicle_plate: optionalText(PLATE_MAX),
});

export type Participant = z.infer<typeof participantSchema>;
export const PARTICIPANT_FIELDS = ["email", "first_name", "last_name", "company_name", "phone", "vehicle_plate"] as const;

// The form name of a field of row i: p0_email, p0_first_name, ...
export function participantField(index: number, field: (typeof PARTICIPANT_FIELDS)[number]): string {
  return `p${index}_${field}`;
}

// The rows a form sent: row i exists when its first name was sent; at most PARTICIPANTS_MAX rows are read.
export function participantValues(formData: FormData): { values: Record<string, string>; count: number } {
  const values: Record<string, string> = {};
  let count = 0;
  while (count < PARTICIPANTS_MAX + 1 && formData.has(participantField(count, "first_name"))) {
    for (const field of PARTICIPANT_FIELDS) {
      const value = formData.get(participantField(count, field));
      values[participantField(count, field)] = typeof value === "string" ? value : "";
    }
    count++;
  }
  return { values, count };
}

export type ParsedParticipants =
  | { ok: true; rows: Participant[] }
  | { ok: false; errors: Record<string, ValidationKey>; countError: boolean };

// The rows parsed one by one, with the errors keyed by their form names; the same email twice is refused on the
// later row (Y10), compared as the database does, lower(trim(email)).
export function parseParticipants(values: Record<string, string>, count: number, max = PARTICIPANTS_MAX): ParsedParticipants {
  if (count < 1 || count > max) {
    return { ok: false, errors: {}, countError: true };
  }
  const errors: Record<string, ValidationKey> = {};
  const rows: Participant[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < count; i++) {
    const row = Object.fromEntries(PARTICIPANT_FIELDS.map((f) => [f, values[participantField(i, f)] ?? ""]));
    const parsed = participantSchema.safeParse(row);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const name = participantField(i, issue.path[0] as (typeof PARTICIPANT_FIELDS)[number]);
        if (!(name in errors)) {
          errors[name] = Object.values(V).includes(issue.message as ValidationKey)
            ? (issue.message as ValidationKey)
            : V.invalid;
        }
      }
      continue;
    }
    if (parsed.data.email !== "") {
      if (seen.has(parsed.data.email)) {
        errors[participantField(i, "email")] = V.sameParticipant;
      }
      seen.add(parsed.data.email);
    }
    rows.push(parsed.data);
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors, countError: false } : { ok: true, rows };
}

export type TypeRequirements = {
  requires_email: boolean;
  requires_phone: boolean;
  requires_company: boolean;
  requires_vehicle_plate: boolean;
};

// The fields a visit type requires that a row lacks (Y8, X5). The phone of a row with an email that matches a
// visitor with a stored phone is not missing: the database fills a missing phone, never overwrites it (Y6).
export function missingRequirements(
  rows: Participant[],
  type: TypeRequirements,
  storedPhone: ReadonlySet<string>,
): Record<string, ValidationKey> {
  const errors: Record<string, ValidationKey> = {};
  rows.forEach((row, i) => {
    if (type.requires_email && row.email === "") errors[participantField(i, "email")] = V.typeRequires;
    if (type.requires_phone && row.phone === "" && !(row.email !== "" && storedPhone.has(row.email))) {
      errors[participantField(i, "phone")] = V.typeRequires;
    }
    if (type.requires_company && row.company_name === "") errors[participantField(i, "company_name")] = V.typeRequires;
    if (type.requires_vehicle_plate && row.vehicle_plate === "") {
      errors[participantField(i, "vehicle_plate")] = V.typeRequires;
    }
  });
  return errors;
}

// The emails whose phone the server must look up (X5): only when the type requires a phone and the row has none.
export function phoneLookups(rows: Participant[], type: TypeRequirements): string[] {
  if (!type.requires_phone) return [];
  return rows.filter((row) => row.phone === "" && row.email !== "").map((row) => row.email);
}

// A row as the RPCs take it (unit 10): the six keys, blanks as null.
export function rpcParticipant(row: Participant): Record<(typeof PARTICIPANT_FIELDS)[number], string | null> {
  const blank = (value: string) => (value === "" ? null : value);
  return {
    email: blank(row.email),
    first_name: row.first_name,
    last_name: row.last_name,
    company_name: blank(row.company_name),
    phone: blank(row.phone),
    vehicle_plate: blank(row.vehicle_plate),
  };
}

// Today at a site, YYYY-MM-DD in its time zone (Y9): the check before the RPC, so that the error lands on the start
// date; the database trigger stays the enforcement.
export function siteToday(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
