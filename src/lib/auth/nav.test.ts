import { describe, expect, it } from "vitest";

import type { Actor } from "./actor";
import { canScheduleVisits, homeFor, isActive, isClientAdmin, isSiteResponsible, navFor } from "./nav";

const platformAdmin: Actor = { kind: "platform_admin", userId: "u1" };
const clientAdmin: Actor = {
  kind: "individual",
  userId: "u2",
  clientId: "c1",
  displayName: "Admin",
  isClientAdmin: true,
  site: null,
};
const adminAndResponsible: Actor = {
  ...clientAdmin,
  userId: "u5",
  site: { siteId: "s1", isResponsible: true, isHost: false, isHse: false },
};
const responsible: Actor = { ...adminAndResponsible, userId: "u6", isClientAdmin: false };
const host: Actor = { ...responsible, userId: "u7", site: { siteId: "s1", isResponsible: false, isHost: true, isHse: false } };
const reception: Actor = {
  kind: "shared",
  userId: "u3",
  clientId: "c1",
  displayName: "Reception",
  siteId: "s1",
  sharedKind: "reception",
};
const unresolved: Actor = { kind: "unresolved", userId: "u4", reason: "no_rows" };
const hse: Actor = { ...responsible, userId: "u8", site: { siteId: "s1", isResponsible: false, isHost: false, isHse: true } };

describe("isClientAdmin", () => {
  it("is true only for an individual account with the flag", () => {
    expect(isClientAdmin(clientAdmin)).toBe(true);
    expect(isClientAdmin(adminAndResponsible)).toBe(true);
    for (const actor of [platformAdmin, responsible, reception, unresolved]) {
      expect(isClientAdmin(actor)).toBe(false);
    }
  });
});

describe("isSiteResponsible", () => {
  it("is true only for a site-responsible who is not a client-admin (T2)", () => {
    expect(isSiteResponsible(responsible)).toBe(true);
    for (const actor of [platformAdmin, clientAdmin, adminAndResponsible, host, reception, unresolved]) {
      expect(isSiteResponsible(actor)).toBe(false);
    }
  });
});

describe("canScheduleVisits", () => {
  it("is true for client-admins, site-responsibles and hosts (Y4)", () => {
    for (const actor of [clientAdmin, adminAndResponsible, responsible, host]) {
      expect(canScheduleVisits(actor)).toBe(true);
    }
    for (const actor of [platformAdmin, reception, unresolved, hse]) {
      expect(canScheduleVisits(actor)).toBe(false);
    }
  });
});

describe("navFor", () => {
  it("gives a platform admin the clients of the platform", () => {
    expect(navFor(platformAdmin)).toEqual([{ href: "/platform/clients", label: "clients" }]);
  });

  it("gives a client-admin the visits, the accounts, the sites, the two catalogs and the settings of the client", () => {
    for (const actor of [clientAdmin, adminAndResponsible]) {
      expect(navFor(actor)).toEqual([
        { href: "/visits", label: "visits" },
        { href: "/client/accounts", label: "accounts" },
        { href: "/client/sites", label: "sites" },
        { href: "/client/visit-types", label: "visitTypes" },
        { href: "/client/refusal-reasons", label: "refusalReasons" },
        { href: "/client/settings", label: "settings" },
      ]);
    }
  });

  it("gives a site-responsible the visits, the accounts and the settings of his site", () => {
    expect(navFor(responsible)).toEqual([
      { href: "/visits", label: "visits" },
      { href: "/site/accounts", label: "accounts" },
      { href: "/site/settings", label: "settings" },
    ]);
  });

  it("gives a host the visits only (Y4)", () => {
    expect(navFor(host)).toEqual([{ href: "/visits", label: "visits" }]);
  });

  it("gives every other actor the home page", () => {
    for (const actor of [reception, unresolved, hse]) {
      expect(navFor(actor)).toEqual([{ href: "/", label: "home" }]);
    }
  });
});

describe("homeFor", () => {
  it("sends a platform admin to the clients list", () => {
    expect(homeFor(platformAdmin)).toBe("/platform/clients");
  });

  it("sends a client-admin to the accounts list, also when he is site-responsible", () => {
    expect(homeFor(clientAdmin)).toBe("/client/accounts");
    expect(homeFor(adminAndResponsible)).toBe("/client/accounts");
  });

  it("sends a site-responsible to the accounts of his site", () => {
    expect(homeFor(responsible)).toBe("/site/accounts");
  });

  it("sends a host who is neither site-responsible nor client-admin to the visits (Y4)", () => {
    expect(homeFor(host)).toBe("/visits");
  });

  it("keeps every other actor on the actor page", () => {
    expect(homeFor(hse)).toBeNull();
    expect(homeFor(reception)).toBeNull();
    expect(homeFor(unresolved)).toBeNull();
  });
});

describe("isActive", () => {
  const clients = { href: "/platform/clients", label: "clients" } as const;
  const accounts = { href: "/client/accounts", label: "accounts" } as const;
  const home = { href: "/", label: "home" } as const;

  it("matches an item and its sub-paths", () => {
    expect(isActive(clients, "/platform/clients")).toBe(true);
    expect(isActive(clients, "/platform/clients/new")).toBe(true);
    expect(isActive(clients, "/platform/clientsx")).toBe(false);
    expect(isActive(accounts, "/client/accounts/new")).toBe(true);
    expect(isActive(accounts, "/client/sites")).toBe(false);
    const settings = { href: "/client/settings", label: "settings" } as const;
    expect(isActive(settings, "/client/sites/s1/settings")).toBe(false);
  });

  it("matches home only exactly", () => {
    expect(isActive(home, "/")).toBe(true);
    expect(isActive(home, "/platform/clients")).toBe(false);
  });
});
