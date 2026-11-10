import { describe, expect, it } from "vitest";

import { approvalsLink, appOrigin } from "./app-url";
import {
  approvable,
  boardState,
  bulkKind,
  compareVisits,
  counters,
  isOverdue,
  rowActions,
  siteTime,
  type BoardState,
  type RowFlags,
} from "./board";

const NOW = new Date("2026-11-10T09:00:00Z");
const later = "2026-11-10T09:20:00Z";
const earlier = "2026-11-10T08:59:59Z";
const ok: RowFlags = { noNotice: false, needsNotice: false, needsDocument: false };

describe("boardState (J8, J10)", () => {
  it("reads the arrival of today of an expected participant", () => {
    expect(boardState("expected", null, NOW)).toBe("expected");
    expect(boardState("expected", { status: "started", waitExpiresAt: null }, NOW)).toBe("expected");
    expect(boardState("expected", { status: "awaiting_host", waitExpiresAt: later }, NOW)).toBe("waiting");
    expect(boardState("expected", { status: "awaiting_host", waitExpiresAt: earlier }, NOW)).toBe("noAnswer");
    expect(boardState("expected", { status: "awaiting_host", waitExpiresAt: NOW.toISOString() }, NOW)).toBe("noAnswer");
    expect(boardState("expected", { status: "approved", waitExpiresAt: later }, NOW)).toBe("approved");
    expect(boardState("expected", { status: "checked_in", waitExpiresAt: later }, NOW)).toBe("onSite");
    expect(boardState("expected", { status: "checked_out", waitExpiresAt: later }, NOW)).toBe("checkedOut");
    expect(boardState("expected", { status: "expired", waitExpiresAt: earlier }, NOW)).toBe("sentAway");
    expect(boardState("expected", { status: "blocked", waitExpiresAt: null }, NOW)).toBe("blocked");
  });

  it("shows the final states of a participant and leaves the others out", () => {
    expect(boardState("refused", { status: "refused", waitExpiresAt: later }, NOW)).toBe("refused");
    expect(boardState("checked_out", null, NOW)).toBe("checkedOut");
    expect(boardState("cancelled", null, NOW)).toBeNull();
    expect(boardState("no_show", null, NOW)).toBeNull();
  });
});

describe("rowActions (K3, K4, J10)", () => {
  it("offers the notice first, then the notification, to both desks", () => {
    for (const desk of ["reception", "responsible"] as const) {
      expect(rowActions("expected", desk, { ...ok, needsNotice: true })).toEqual(["notice"]);
      expect(rowActions("expected", desk, ok)).toEqual(["notify"]);
      expect(rowActions("expected", desk, { ...ok, noNotice: true, needsNotice: true })).toEqual([]);
      expect(rowActions("waiting", desk, ok)).toEqual([]);
      expect(rowActions("approved", desk, ok)).toEqual(["checkIn"]);
      expect(rowActions("onSite", desk, ok)).toEqual(["checkOut"]);
      for (const state of ["checkedOut", "refused", "blocked"] as BoardState[]) {
        expect(rowActions(state, desk, ok)).toEqual([]);
      }
    }
  });

  it("leaves the end of a wait and its renewal to reception", () => {
    expect(rowActions("noAnswer", "reception", ok)).toEqual(["notifyAgain", "sendAway"]);
    expect(rowActions("noAnswer", "reception", { ...ok, needsNotice: true })).toEqual(["notice", "sendAway"]);
    expect(rowActions("sentAway", "reception", ok)).toEqual(["notifyAgain"]);
    expect(rowActions("sentAway", "reception", { ...ok, needsNotice: true })).toEqual(["notice"]);
    expect(rowActions("noAnswer", "responsible", ok)).toEqual([]);
    expect(rowActions("sentAway", "responsible", ok)).toEqual([]);
  });

  it("gives a participant who needs an identity document no action before he is on site", () => {
    const flags = { ...ok, needsDocument: true };
    for (const state of ["expected", "noAnswer", "sentAway", "approved"] as BoardState[]) {
      expect(rowActions(state, "reception", flags)).toEqual([]);
    }
    expect(rowActions("expected", "reception", { ...flags, needsNotice: true })).toEqual([]);
    expect(rowActions("onSite", "reception", flags)).toEqual(["checkOut"]);
  });
});

describe("the bar and the counters (K2, K7)", () => {
  it("groups the notification and its renewal", () => {
    expect(bulkKind("notify")).toBe("notify");
    expect(bulkKind("notifyAgain")).toBe("notify");
    expect(bulkKind("checkIn")).toBe("checkIn");
    expect(bulkKind("checkOut")).toBe("checkOut");
    expect(bulkKind("notice")).toBeNull();
    expect(bulkKind("sendAway")).toBeNull();
  });

  it("counts Expected, Waiting with No answer, and On site", () => {
    expect(counters(["expected", "expected", "waiting", "noAnswer", "onSite", "approved", "sentAway"])).toEqual({
      expected: 2,
      waiting: 2,
      onSite: 1,
    });
  });

  it("counts the waits a host can still approve", () => {
    const arrivals = [
      { status: "awaiting_host", waitExpiresAt: later },
      { status: "awaiting_host", waitExpiresAt: earlier },
      { status: "approved", waitExpiresAt: later },
    ];
    expect(approvable(arrivals, NOW)).toBe(1);
  });
});

describe("times and order (K6, K12)", () => {
  it("formats an instant in the time zone of the site", () => {
    expect(siteTime("2026-11-10T09:20:00Z", "Europe/Brussels")).toBe("10:20");
    expect(siteTime("2026-07-10T09:20:00Z", "Europe/Brussels")).toBe("11:20");
    expect(siteTime(new Date("2026-11-10T23:05:00Z"), "UTC")).toBe("23:05");
  });

  it("marks an arrival of an earlier day, and one past the end time of the last day, as overdue", () => {
    const base = { arrivalDate: "2026-11-10", today: "2026-11-10", lastDay: "2026-11-10", endTime: "17:00:00" };
    expect(isOverdue({ ...base, nowTime: "17:01" })).toBe(true);
    expect(isOverdue({ ...base, nowTime: "17:00" })).toBe(false);
    expect(isOverdue({ ...base, endTime: null, nowTime: "23:00" })).toBe(false);
    expect(isOverdue({ ...base, lastDay: "2026-11-11", nowTime: "23:00" })).toBe(false);
    expect(isOverdue({ ...base, arrivalDate: "2026-11-09", lastDay: "2026-11-11", nowTime: "08:00" })).toBe(true);
  });

  it("orders the visits by start time, without one last, then by host", () => {
    const visits = [
      { startTime: null, host: "A", id: "1" },
      { startTime: "14:00:00", host: "B", id: "2" },
      { startTime: "09:00:00", host: "C", id: "3" },
      { startTime: "09:00:00", host: "A", id: "4" },
    ];
    expect([...visits].sort(compareVisits).map((v) => v.id)).toEqual(["4", "3", "2", "1"]);
  });
});

describe("APP_URL (J9)", () => {
  it("accepts an http or https origin, with or without a trailing slash", () => {
    expect(appOrigin("http://127.0.0.1:3000")).toBe("http://127.0.0.1:3000");
    expect(appOrigin("https://app.example.test/")).toBe("https://app.example.test");
    expect(approvalsLink({ APP_URL: "http://127.0.0.1:3000" })).toBe("http://127.0.0.1:3000/approvals");
  });

  it("refuses a missing, blank or invalid value, another scheme, a path, a query, a fragment or credentials", () => {
    for (const value of [undefined, "", " http://a.test", "a.test", "ftp://a.test", "http://a.test/app", "http://a.test?x=1",
      "http://a.test#x", "http://u:p@a.test", "javascript:alert(1)"]) {
      expect(appOrigin(value)).toBeNull();
    }
    expect(approvalsLink({})).toBeNull();
  });
});
