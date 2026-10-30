import { describe, expect, it } from "vitest";

import { NAME_MAX } from "@/lib/validation/limits";

import { isSharedKind, missingKinds, roleKeys, sharedDisplayName } from "./roles";

describe("sharedDisplayName", () => {
  it("names a shared account after its kind and its site (Q1)", () => {
    expect(sharedDisplayName("Reception", "Brussels office")).toBe("Reception, Brussels office");
  });

  it("stays within the name limit", () => {
    const name = sharedDisplayName("Security", "x".repeat(NAME_MAX));
    expect(name).toHaveLength(NAME_MAX);
    expect(name.startsWith("Security, x")).toBe(true);
  });
});

describe("missingKinds", () => {
  it("lists the kinds a site lacks, in order", () => {
    expect(missingKinds([])).toEqual(["reception", "security"]);
    expect(missingKinds([{ kind: "security" }])).toEqual(["reception"]);
    expect(missingKinds([{ kind: "reception" }, { kind: "security" }])).toEqual([]);
  });
});

describe("isSharedKind", () => {
  it("accepts reception and security only", () => {
    expect(isSharedKind("reception")).toBe(true);
    expect(isSharedKind("security")).toBe(true);
    expect(isSharedKind("host")).toBe(false);
    expect(isSharedKind(null)).toBe(false);
  });
});

describe("roleKeys", () => {
  const member = { is_responsible: true, is_host: false, is_hse: true };

  it("gives the badges of an individual account in a fixed order", () => {
    expect(roleKeys({ isClientAdmin: true, member, sharedKind: null })).toEqual([
      "clientAdmin",
      "responsible",
      "hse",
    ]);
    expect(roleKeys({ isClientAdmin: true, member: null, sharedKind: null })).toEqual(["clientAdmin"]);
  });

  it("gives the kind of a shared account", () => {
    expect(roleKeys({ isClientAdmin: false, member: null, sharedKind: "security" })).toEqual(["security"]);
    expect(roleKeys({ isClientAdmin: false, member: null, sharedKind: "other" })).toEqual([]);
  });
});
