import { describe, expect, it } from "vitest";

import { editableOnSite } from "./site-accounts";

const member = (is_responsible: boolean) => ({ is_responsible });

describe("editableOnSite (N3, T3, T5)", () => {
  it("allows the members that are not responsible, and the shared accounts", () => {
    expect(editableOnSite({ isClientAdmin: false, member: member(false), sharedKind: null })).toBe(true);
    expect(editableOnSite({ isClientAdmin: false, member: null, sharedKind: "reception" })).toBe(true);
    expect(editableOnSite({ isClientAdmin: false, member: null, sharedKind: "security" })).toBe(true);
  });

  it("refuses a client-admin, a responsible (also oneself) and an account without a site row", () => {
    expect(editableOnSite({ isClientAdmin: true, member: member(false), sharedKind: null })).toBe(false);
    expect(editableOnSite({ isClientAdmin: false, member: member(true), sharedKind: null })).toBe(false);
    expect(editableOnSite({ isClientAdmin: false, member: null, sharedKind: null })).toBe(false);
    expect(editableOnSite({ isClientAdmin: false, member: null, sharedKind: "kiosk" })).toBe(false);
  });
});
