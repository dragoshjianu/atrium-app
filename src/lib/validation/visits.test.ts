import { describe, expect, it } from "vitest";

import { V } from "./fields";
import {
  missingRequirements,
  parseParticipants,
  participantValues,
  phoneLookups,
  rpcParticipant,
  siteToday,
  visitSchema,
} from "./visits";

const id = "5eed0000-0000-0000-0000-00000000e022";
const visit = {
  hostUserId: id,
  visitTypeId: id,
  purpose: " Audit ",
  startDate: "2026-11-03",
  endDate: "2026-11-04",
  startTime: "",
  endTime: "",
};

describe("visitSchema", () => {
  it("accepts a range of days without times and trims the purpose (Y10)", () => {
    const parsed = visitSchema.safeParse(visit);
    expect(parsed.success && parsed.data.purpose).toBe("Audit");
  });

  it("refuses an end before the start, one time alone, an end time not after the start", () => {
    const issue = (value: object) => {
      const parsed = visitSchema.safeParse({ ...visit, ...value });
      return parsed.success ? null : [String(parsed.error.issues[0].path[0]), parsed.error.issues[0].message];
    };
    expect(issue({ endDate: "2026-11-02" })).toEqual(["endDate", V.dateOrder]);
    expect(issue({ startTime: "09:00" })).toEqual(["endTime", V.visitTimesPair]);
    expect(issue({ endTime: "09:00" })).toEqual(["startTime", V.visitTimesPair]);
    expect(issue({ startTime: "10:00", endTime: "10:00" })).toEqual(["endTime", V.visitTimesOrder]);
    expect(issue({ startDate: "2026-02-30" })).toEqual(["startDate", V.date]);
    expect(issue({ purpose: "x".repeat(501) })).toEqual(["purpose", V.tooLong]);
    expect(issue({ hostUserId: "" })).toEqual(["hostUserId", V.required]);
  });
});

function form(rows: Record<string, string>[]): FormData {
  const data = new FormData();
  rows.forEach((row, i) => {
    for (const field of ["email", "first_name", "last_name", "company_name", "phone", "vehicle_plate"]) {
      data.set(`p${i}_${field}`, row[field] ?? "");
    }
  });
  return data;
}

describe("participants", () => {
  it("reads the rows a form sent", () => {
    const { values, count } = participantValues(form([{ first_name: "Ana" }, { first_name: "Eva" }]));
    expect(count).toBe(2);
    expect(values.p1_first_name).toBe("Eva");
  });

  it("refuses no row and more than 20 (Z2)", () => {
    expect(parseParticipants({}, 0)).toEqual({ ok: false, errors: {}, countError: true });
    const many = participantValues(form(Array.from({ length: 21 }, () => ({ first_name: "A", last_name: "B" }))));
    expect(many.count).toBe(21);
    expect(parseParticipants(many.values, many.count)).toMatchObject({ countError: true });
  });

  it("needs both names and refuses the same email twice, compared trimmed and in lower case (Y10)", () => {
    const { values, count } = participantValues(
      form([
        { email: "Ana@Example.test ", first_name: "Ana", last_name: "Pop" },
        { email: "ana@example.test", first_name: "Ana", last_name: "Pop" },
        { first_name: " ", last_name: "X" },
      ]),
    );
    expect(parseParticipants(values, count)).toEqual({
      ok: false,
      errors: { p1_email: V.sameParticipant, p2_first_name: V.required },
      countError: false,
    });
  });

  it("gives the RPC the six keys with blanks as null", () => {
    const { values, count } = participantValues(form([{ email: " ", first_name: " Eva ", last_name: "Ion", company_name: "" }]));
    const parsed = parseParticipants(values, count);
    expect(parsed.ok && rpcParticipant(parsed.rows[0])).toEqual({
      email: null,
      first_name: "Eva",
      last_name: "Ion",
      company_name: null,
      phone: null,
      vehicle_plate: null,
    });
  });
});

describe("missingRequirements", () => {
  const type = { requires_email: true, requires_phone: true, requires_company: true, requires_vehicle_plate: true };
  const row = { email: "", first_name: "A", last_name: "B", company_name: "", phone: "", vehicle_plate: "" };

  it("puts each field the type requires on its row (Y8, X5)", () => {
    expect(missingRequirements([row], type, new Set())).toEqual({
      p0_email: V.typeRequires,
      p0_phone: V.typeRequires,
      p0_company_name: V.typeRequires,
      p0_vehicle_plate: V.typeRequires,
    });
  });

  it("accepts an empty phone when the email matches a visitor with a stored phone (Y6)", () => {
    const known = { ...row, email: "ana@example.test", company_name: "C", vehicle_plate: "P" };
    expect(missingRequirements([known], type, new Set(["ana@example.test"]))).toEqual({});
    expect(phoneLookups([known, row], type)).toEqual(["ana@example.test"]);
    expect(phoneLookups([known], { ...type, requires_phone: false })).toEqual([]);
  });
});

describe("siteToday", () => {
  it("is the day in the site's time zone (Y9)", () => {
    const now = new Date("2026-11-01T23:30:00Z");
    expect(siteToday("Europe/Brussels", now)).toBe("2026-11-02");
    expect(siteToday("America/New_York", now)).toBe("2026-11-01");
  });
});
