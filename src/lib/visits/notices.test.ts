import { describe, expect, it } from "vitest";

import { cancelNotices, createNotices, editNotices, scheduleChanged, sendInOrder } from "./notices";

const schedule = { startDate: "2026-11-03", endDate: "2026-11-04", startTime: "09:00:00", endTime: "11:00:00" };

describe("scheduleChanged", () => {
  it("compares the dates and the times on HH:MM", () => {
    expect(scheduleChanged(schedule, { ...schedule, startTime: "09:00", endTime: "11:00" })).toBe(false);
    expect(scheduleChanged(schedule, { ...schedule, endDate: "2026-11-05" })).toBe(true);
    expect(scheduleChanged(schedule, { ...schedule, startTime: null, endTime: null })).toBe(true);
  });
});

describe("createNotices", () => {
  it("invites the visitors and tells the host only when someone else creates the visit (Y12)", () => {
    expect(createNotices("h1", "h1")).toEqual({ visitors: "invitation", hosts: [] });
    expect(createNotices("h1", "a1")).toEqual({ visitors: "invitation", hosts: [{ userId: "h1", notice: "created" }] });
  });
});

describe("editNotices", () => {
  const before = { hostUserId: "h1", schedule };

  it("tells nobody about a change of type or purpose", () => {
    expect(editNotices(before, before, "r1")).toEqual({ visitors: null, hosts: [] });
  });

  it("updates the visitors and the host when someone else moves the visit (X9)", () => {
    const after = { hostUserId: "h1", schedule: { ...schedule, endDate: "2026-11-06" } };
    expect(editNotices(before, after, "r1")).toEqual({ visitors: "update", hosts: [{ userId: "h1", notice: "updated" }] });
    expect(editNotices(before, after, "h1")).toEqual({ visitors: "update", hosts: [] });
  });

  it("tells both hosts and updates the visitors on a change of host (Y12, X9)", () => {
    expect(editNotices(before, { hostUserId: "h2", schedule }, "r1")).toEqual({
      visitors: "update",
      hosts: [
        { userId: "h1", notice: "removed" },
        { userId: "h2", notice: "assigned" },
      ],
    });
    expect(editNotices(before, { hostUserId: "r1", schedule }, "r1").hosts).toEqual([{ userId: "h1", notice: "removed" }]);
    expect(editNotices({ hostUserId: "r1", schedule }, { hostUserId: "h2", schedule }, "r1").hosts).toEqual([
      { userId: "h2", notice: "assigned" },
    ]);
  });
});

describe("cancelNotices", () => {
  it("tells the visitors and the host when someone else cancels", () => {
    expect(cancelNotices("h1", "a1")).toEqual({ visitors: "cancelled", hosts: [{ userId: "h1", notice: "cancelled" }] });
    expect(cancelNotices("h1", "h1").hosts).toEqual([]);
  });
});

describe("sendInOrder", () => {
  it("sends in order and stops at the first failure, counting the rest as not sent (X10)", async () => {
    const sent: number[] = [];
    const notSent = await sendInOrder([1, 2, 3, 4], async (n) => {
      sent.push(n);
      return n !== 2;
    });
    expect(sent).toEqual([1, 2]);
    expect(notSent).toBe(3);
    expect(await sendInOrder([1, 2], async () => true)).toBe(0);
    expect(await sendInOrder([], async () => false)).toBe(0);
  });
});
