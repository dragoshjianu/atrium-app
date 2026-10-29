import { describe, expect, it } from "vitest";

import type { Actor } from "./actor";
import { homeFor, isActive, navFor } from "./nav";

const platformAdmin: Actor = { kind: "platform_admin", userId: "u1" };
const clientAdmin: Actor = {
  kind: "individual",
  userId: "u2",
  clientId: "c1",
  displayName: "Admin",
  isClientAdmin: true,
  site: null,
};
const reception: Actor = {
  kind: "shared",
  userId: "u3",
  clientId: "c1",
  displayName: "Reception",
  siteId: "s1",
  sharedKind: "reception",
};
const unresolved: Actor = { kind: "unresolved", userId: "u4", reason: "no_rows" };

describe("navFor", () => {
  it("gives a platform admin the clients of the platform", () => {
    expect(navFor(platformAdmin)).toEqual([{ href: "/platform/clients", label: "clients" }]);
  });

  it("gives every other actor the home page until their areas exist", () => {
    for (const actor of [clientAdmin, reception, unresolved]) {
      expect(navFor(actor)).toEqual([{ href: "/", label: "home" }]);
    }
  });
});

describe("homeFor", () => {
  it("sends a platform admin to the clients list", () => {
    expect(homeFor(platformAdmin)).toBe("/platform/clients");
  });

  it("keeps every other actor on the actor page", () => {
    expect(homeFor(clientAdmin)).toBeNull();
    expect(homeFor(reception)).toBeNull();
    expect(homeFor(unresolved)).toBeNull();
  });
});

describe("isActive", () => {
  const clients = { href: "/platform/clients", label: "clients" } as const;
  const home = { href: "/", label: "home" } as const;

  it("matches an item and its sub-paths", () => {
    expect(isActive(clients, "/platform/clients")).toBe(true);
    expect(isActive(clients, "/platform/clients/new")).toBe(true);
    expect(isActive(clients, "/platform/clientsx")).toBe(false);
  });

  it("matches home only exactly", () => {
    expect(isActive(home, "/")).toBe(true);
    expect(isActive(home, "/platform/clients")).toBe(false);
  });
});
