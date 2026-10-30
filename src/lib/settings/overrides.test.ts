import { describe, expect, it } from "vitest";

import { formTime, ineffectiveRetentions, retentionsAboveClient, saveKind, type ClientSettings, type SiteOverrides } from "./overrides";

const client: ClientSettings = {
  auto_checkout_time: "22:00:00",
  working_hours_start: "08:00:00",
  working_hours_end: "18:00:00",
  host_wait_minutes: 25,
  number_retention_months: 12,
  retention_months: 10,
};
const none: SiteOverrides = {
  auto_checkout_time: null,
  working_hours_start: null,
  working_hours_end: null,
  host_wait_minutes: null,
  number_retention_months: null,
  retention_months: null,
};

describe("ineffectiveRetentions", () => {
  it("flags a retention override above the current client value (U9)", () => {
    expect(ineffectiveRetentions(client, { ...none, retention_months: 11 })).toEqual(["retention_months"]);
    expect(ineffectiveRetentions(client, { ...none, number_retention_months: 13, retention_months: 11 })).toEqual([
      "number_retention_months",
      "retention_months",
    ]);
  });

  it("does not flag an equal or lower override, another setting, or a site without a row", () => {
    expect(ineffectiveRetentions(client, { ...none, retention_months: 10, number_retention_months: 1 })).toEqual([]);
    expect(ineffectiveRetentions(client, { ...none, host_wait_minutes: 120 })).toEqual([]);
    expect(ineffectiveRetentions(client, null)).toEqual([]);
  });
});

describe("retentionsAboveClient", () => {
  it("refuses a retention above the client value on insert (the trigger of unit 4)", () => {
    expect(retentionsAboveClient(client, null, { ...none, retention_months: 11 })).toEqual(["retention_months"]);
    expect(retentionsAboveClient(client, null, { ...none, retention_months: 10 })).toEqual([]);
  });

  it("refuses it on update only when that retention changes", () => {
    const existing = { ...none, retention_months: 11 };
    expect(retentionsAboveClient(client, existing, { ...existing, host_wait_minutes: 15 })).toEqual([]);
    expect(retentionsAboveClient(client, existing, { ...existing, retention_months: 12 })).toEqual(["retention_months"]);
    expect(retentionsAboveClient(client, existing, { ...existing, retention_months: 9 })).toEqual([]);
    expect(retentionsAboveClient(client, existing, { ...none, number_retention_months: 13 })).toEqual([
      "number_retention_months",
    ]);
  });
});

describe("saveKind", () => {
  it("inserts, updates or deletes the site row (U8)", () => {
    const some = { ...none, host_wait_minutes: 15 };
    expect(saveKind(null, some)).toBe("insert");
    expect(saveKind(some, { ...some, host_wait_minutes: 20 })).toBe("update");
    expect(saveKind(some, none)).toBe("delete");
    expect(saveKind(null, none)).toBe("none");
  });
});

describe("formTime", () => {
  it("shows a time of the database as HH:MM", () => {
    expect(formTime("22:00:00")).toBe("22:00");
    expect(formTime("07:30")).toBe("07:30");
    expect(formTime(null)).toBe("");
  });
});
