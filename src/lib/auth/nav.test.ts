import { describe, expect, it } from "vitest";

import type { Actor } from "./actor";
import {
  canApprove,
  canScheduleVisits,
  canUseArrivals,
  homeFor,
  isActive,
  isClientAdmin,
  isReception,
  isSiteResponsible,
  navFor,
} from "./nav";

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
const responsibleHost: Actor = { ...responsible, userId: "u9", site: { siteId: "s1", isResponsible: true, isHost: true, isHse: false } };
const adminHost: Actor = { ...clientAdmin, userId: "u10", site: { siteId: "s1", isResponsible: false, isHost: true, isHse: false } };
const security: Actor = { ...reception, userId: "u11", displayName: "Security", sharedKind: "security" };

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

describe("the step 6b areas (J8, J12)", () => {
  it("opens the board to reception and to site-responsibles who are not client-admins", () => {
    expect(isReception(reception)).toBe(true);
    expect(isReception(security)).toBe(false);
    for (const actor of [reception, responsible, responsibleHost]) {
      expect(canUseArrivals(actor)).toBe(true);
    }
    for (const actor of [platformAdmin, clientAdmin, adminAndResponsible, adminHost, host, hse, security, unresolved]) {
      expect(canUseArrivals(actor)).toBe(false);
    }
  });

  it("opens the approvals to individual accounts with is_host, client-admins included", () => {
    for (const actor of [host, responsibleHost, adminHost]) {
      expect(canApprove(actor)).toBe(true);
    }
    for (const actor of [platformAdmin, clientAdmin, adminAndResponsible, responsible, hse, reception, security, unresolved]) {
      expect(canApprove(actor)).toBe(false);
    }
  });
});

describe("navFor", () => {
  it("gives a platform admin the clients of the platform", () => {
    expect(navFor(platformAdmin)).toEqual([{ href: "/platform/clients", label: "clients" }]);
  });

  const clientItems = [
    { href: "/visits", label: "visits" },
    { href: "/client/accounts", label: "accounts" },
    { href: "/client/sites", label: "sites" },
    { href: "/client/visit-types", label: "visitTypes" },
    { href: "/client/refusal-reasons", label: "refusalReasons" },
    { href: "/client/settings", label: "settings" },
    { href: "/client/privacy-notice", label: "privacyNotice" },
  ];

  it("gives a client-admin the visits, the accounts, the sites, the two catalogs, the settings and the privacy notice of the client", () => {
    for (const actor of [clientAdmin, adminAndResponsible]) {
      expect(navFor(actor)).toEqual(clientItems);
    }
  });

  it("adds the approvals at the end for a client-admin who is a host of a site (K10)", () => {
    expect(navFor(adminHost)).toEqual([...clientItems, { href: "/approvals", label: "approvals" }]);
  });

  it("gives a site-responsible the visits, the board, the accounts and the settings of his site", () => {
    expect(navFor(responsible)).toEqual([
      { href: "/visits", label: "visits" },
      { href: "/arrivals", label: "arrivals" },
      { href: "/site/accounts", label: "accounts" },
      { href: "/site/settings", label: "settings" },
    ]);
  });

  it("adds the approvals after the board for a site-responsible who is a host", () => {
    expect(navFor(responsibleHost)).toEqual([
      { href: "/visits", label: "visits" },
      { href: "/arrivals", label: "arrivals" },
      { href: "/approvals", label: "approvals" },
      { href: "/site/accounts", label: "accounts" },
      { href: "/site/settings", label: "settings" },
    ]);
  });

  it("gives a host the visits and the approvals (Y4, J12)", () => {
    expect(navFor(host)).toEqual([
      { href: "/visits", label: "visits" },
      { href: "/approvals", label: "approvals" },
    ]);
  });

  it("gives reception the board of the day (J8)", () => {
    expect(navFor(reception)).toEqual([{ href: "/arrivals", label: "arrivals" }]);
  });

  it("gives every other actor the home page", () => {
    for (const actor of [security, unresolved, hse]) {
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

  it("sends a host who is neither site-responsible nor client-admin to the visits (Y4, J12)", () => {
    expect(homeFor(host)).toBe("/visits");
  });

  it("sends reception to the board of the day (J8)", () => {
    expect(homeFor(reception)).toBe("/arrivals");
  });

  it("keeps every other actor on the actor page", () => {
    expect(homeFor(hse)).toBeNull();
    expect(homeFor(security)).toBeNull();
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
