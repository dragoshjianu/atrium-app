import { describe, expect, it } from "vitest";

import type { Actor } from "@/lib/auth/actor";

import { canChooseHost, canEditVisit, isVisitEditor, siteChoice, type VisitAccess } from "./access";

const base = { kind: "individual", clientId: "c1", displayName: "X" } as const;
const admin: Actor = { ...base, userId: "a1", isClientAdmin: true, site: null };
const otherAdmin: Actor = { ...base, userId: "a2", isClientAdmin: true, site: null };
const responsible: Actor = { ...base, userId: "r1", isClientAdmin: false, site: { siteId: "s1", isResponsible: true, isHost: false, isHse: false } };
const otherResponsible: Actor = { ...base, userId: "r2", isClientAdmin: false, site: { siteId: "s2", isResponsible: true, isHost: false, isHse: false } };
const host: Actor = { ...base, userId: "h1", isClientAdmin: false, site: { siteId: "s1", isResponsible: false, isHost: true, isHse: false } };
const otherHost: Actor = { ...host, userId: "h2" };
const hse: Actor = { ...base, userId: "e1", isClientAdmin: false, site: { siteId: "s1", isResponsible: false, isHost: false, isHse: true } };
const reception: Actor = { kind: "shared", userId: "x1", clientId: "c1", displayName: "R", siteId: "s1", sharedKind: "reception" };

const visit: VisitAccess = { siteId: "s1", hostUserId: "h1", createdBy: "a1", cancelledAt: null, zone: "office" };

describe("isVisitEditor", () => {
  it("is the client-admin who created it, the site-responsibles of its site and its host (X1)", () => {
    for (const actor of [admin, responsible, host]) expect(isVisitEditor(actor, visit)).toBe(true);
    for (const actor of [otherAdmin, otherResponsible, otherHost, hse, reception]) expect(isVisitEditor(actor, visit)).toBe(false);
  });
});

describe("canEditVisit", () => {
  it("needs an office visit that is not cancelled (X1, X2)", () => {
    expect(canEditVisit(host, visit)).toBe(true);
    expect(canEditVisit(host, { ...visit, cancelledAt: "2026-11-01T10:00:00Z" })).toBe(false);
    expect(canEditVisit(responsible, { ...visit, zone: "gate" })).toBe(false);
    expect(canEditVisit(otherAdmin, visit)).toBe(false);
  });
});

describe("canChooseHost", () => {
  it("lets client-admins and site-responsibles choose, not a host (Y10)", () => {
    expect(canChooseHost(admin, "s1", null)).toBe(true);
    expect(canChooseHost(admin, "s1", "a1")).toBe(true);
    expect(canChooseHost(admin, "s1", "r1")).toBe(false);
    expect(canChooseHost(responsible, "s1", "h1")).toBe(true);
    expect(canChooseHost(otherResponsible, "s1", null)).toBe(false);
    expect(canChooseHost(host, "s1", null)).toBe(false);
    expect(canChooseHost(host, "s1", "h1")).toBe(false);
  });
});

describe("siteChoice", () => {
  it("makes a client-admin choose the site and gives the others their own (Y10)", () => {
    expect(siteChoice(admin)).toBe("choose");
    expect(siteChoice(responsible)).toBe("s1");
    expect(siteChoice(host)).toBe("s1");
    expect(siteChoice(hse)).toBeNull();
    expect(siteChoice(reception)).toBeNull();
  });
});
