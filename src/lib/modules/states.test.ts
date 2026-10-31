import { describe, expect, it } from "vitest";

import { featureState, formatUtc, moduleState, type ModuleStateRow } from "./states";

const row = (over: Partial<ModuleStateRow>): ModuleStateRow => ({
  module_code: "hse",
  label: "HSE",
  is_mandatory: false,
  is_active: false,
  activated_at: null,
  deactivated_at: null,
  purged_at: null,
  purge_deadline: null,
  ...over,
});

describe("formatUtc", () => {
  it("writes a PostgREST timestamp in UTC to the minute, the seconds cut", () => {
    expect(formatUtc("2026-10-30T21:34:34.123456+00:00")).toBe("2026-10-30 21:34 UTC");
    expect(formatUtc("2026-10-30T21:34:59.999999+00:00")).toBe("2026-10-30 21:34 UTC");
    expect(formatUtc("2026-10-30 21:34:00+00")).toBe("2026-10-30 21:34 UTC");
  });

  it("converts another offset to UTC, across the end of a day and of a year", () => {
    expect(formatUtc("2026-10-30T23:34:34+02:00")).toBe("2026-10-30 21:34 UTC");
    expect(formatUtc("2027-01-01T00:30:00+01:00")).toBe("2026-12-31 23:30 UTC");
  });

  it("refuses a value that is not a timestamp", () => {
    expect(() => formatUtc("")).toThrow("not a timestamp");
    expect(() => formatUtc("yesterday")).toThrow("not a timestamp");
  });
});

describe("moduleState", () => {
  it("gives a mandatory module no switch, whatever its row says", () => {
    expect(moduleState(row({ module_code: "visitors", is_mandatory: true, is_active: true }))).toEqual({ kind: "always" });
  });

  it("gives an active module the time of its activation", () => {
    expect(moduleState(row({ is_active: true, activated_at: "2026-10-30T08:05:10+00:00" }))).toEqual({
      kind: "active",
      since: "2026-10-30 08:05 UTC",
    });
  });

  it("gives a deactivated module the time of its deactivation and the deadline of the database", () => {
    const state = moduleState(
      row({
        activated_at: "2026-10-01T08:00:00+00:00",
        deactivated_at: "2026-10-30T21:34:34.5+00:00",
        purge_deadline: "2026-11-29T21:34:34.5+00:00",
      }),
    );
    expect(state).toEqual({ kind: "inactive", since: "2026-10-30 21:34 UTC", deadline: "2026-11-29 21:34 UTC" });
  });

  it("takes the deadline as the database gives it, not from a constant", () => {
    const state = moduleState(
      row({ deactivated_at: "2026-10-30T21:34:00+00:00", purge_deadline: "2026-11-06T21:34:00+00:00" }),
    );
    expect(state).toEqual({ kind: "inactive", since: "2026-10-30 21:34 UTC", deadline: "2026-11-06 21:34 UTC" });
  });

  it("gives a purged module no deadline", () => {
    const state = moduleState(
      row({
        deactivated_at: "2026-09-01T10:00:00+00:00",
        purged_at: "2026-10-01T10:00:00+00:00",
        purge_deadline: "2026-10-01T10:00:00+00:00",
      }),
    );
    expect(state).toEqual({ kind: "inactive", since: "2026-09-01 10:00 UTC", deadline: null });
  });

  it("gives a module never activated no time", () => {
    expect(moduleState(row({}))).toEqual({ kind: "never" });
  });

  it("refuses an active module without its time", () => {
    expect(() => moduleState(row({ is_active: true }))).toThrow("not a timestamp");
  });
});

describe("featureState", () => {
  const feature = { feature_code: "x", is_active: false, activated_at: null, deactivated_at: null };

  it("gives a feature with no row no time", () => {
    expect(featureState(undefined)).toEqual({ kind: "never" });
  });

  it("gives an active feature the time of its activation", () => {
    expect(featureState({ ...feature, is_active: true, activated_at: "2026-10-30T07:00:59+00:00" })).toEqual({
      kind: "active",
      since: "2026-10-30 07:00 UTC",
    });
  });

  it("gives a feature switched off the time, and no deadline: its data follows its module", () => {
    expect(
      featureState({ ...feature, activated_at: "2026-10-29T07:00:00+00:00", deactivated_at: "2026-10-30T07:00:00+00:00" }),
    ).toEqual({ kind: "inactive", since: "2026-10-30 07:00 UTC", deadline: null });
  });
});
