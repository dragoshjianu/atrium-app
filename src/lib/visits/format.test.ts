import { describe, expect, it } from "vitest";

import { dateRange, longDate, shortDate, shortTime, timeRange } from "./format";

describe("dates and times of a visit", () => {
  it("formats a day as it is, without a time zone shift (X11)", () => {
    expect(longDate("2026-11-03")).toBe("Tuesday, November 3, 2026");
    expect(shortDate("2026-01-01")).toBe("Jan 1, 2026");
    expect(shortTime("09:30:00")).toBe("09:30");
  });

  it("shows one day or the first and the last", () => {
    const join = (a: string, b: string) => `${a} to ${b}`;
    expect(dateRange("2026-11-03", "2026-11-03", shortDate, join)).toBe("Nov 3, 2026");
    expect(dateRange("2026-11-03", "2026-11-05", shortDate, join)).toBe("Nov 3, 2026 to Nov 5, 2026");
  });

  it("gives the times or null", () => {
    expect(timeRange("09:00:00", "11:30:00")).toEqual({ start: "09:00", end: "11:30" });
    expect(timeRange(null, null)).toBeNull();
  });
});
