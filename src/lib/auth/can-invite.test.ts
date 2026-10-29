import { describe, expect, it } from "vitest";

import type { Actor } from "./actor";
import { canInvite, type InviteTarget } from "./can-invite";

const platformAdmin: Actor = { kind: "platform_admin", userId: "u1" };
const clientAdmin: Actor = {
  kind: "individual",
  userId: "u2",
  clientId: "c1",
  displayName: "Admin",
  isClientAdmin: true,
  site: null,
};
const responsible: Actor = {
  kind: "individual",
  userId: "u3",
  clientId: "c1",
  displayName: "Responsible",
  isClientAdmin: false,
  site: { siteId: "s1", isResponsible: true, isHost: false, isHse: false },
};
const host: Actor = {
  kind: "individual",
  userId: "u4",
  clientId: "c1",
  displayName: "Host",
  isClientAdmin: false,
  site: { siteId: "s1", isResponsible: false, isHost: true, isHse: false },
};
const reception: Actor = {
  kind: "shared",
  userId: "u5",
  clientId: "c1",
  displayName: "Reception",
  siteId: "s1",
  sharedKind: "reception",
};

const target = (t: Partial<InviteTarget>): InviteTarget => ({
  clientId: "c1",
  accountType: "individual",
  isClientAdmin: false,
  siteId: "s1",
  isResponsible: false,
  ...t,
});
const newClientAdmin = target({ clientId: null, isClientAdmin: true, siteId: null });

describe("canInvite: platform admin", () => {
  it("invites the first client-admin of a new client and a client-admin of any client", () => {
    expect(canInvite(platformAdmin, newClientAdmin)).toBe(true);
    expect(canInvite(platformAdmin, target({ clientId: "c9", isClientAdmin: true, siteId: null }))).toBe(true);
  });

  it("invites no other account and places no one on a site", () => {
    expect(canInvite(platformAdmin, target({}))).toBe(false);
    expect(canInvite(platformAdmin, target({ isClientAdmin: true }))).toBe(false);
    expect(canInvite(platformAdmin, target({ accountType: "shared" }))).toBe(false);
  });
});

describe("canInvite: client-admin", () => {
  it("invites any account of its own client", () => {
    expect(canInvite(clientAdmin, target({}))).toBe(true);
    expect(canInvite(clientAdmin, target({ isResponsible: true }))).toBe(true);
    expect(canInvite(clientAdmin, target({ isClientAdmin: true, siteId: null }))).toBe(true);
    expect(canInvite(clientAdmin, target({ accountType: "shared" }))).toBe(true);
  });

  it("invites nothing for another client or a new client", () => {
    expect(canInvite(clientAdmin, target({ clientId: "c2" }))).toBe(false);
    expect(canInvite(clientAdmin, newClientAdmin)).toBe(false);
  });
});

describe("canInvite: site-responsible (N3)", () => {
  it("invites accounts of its own site that are not client-admins or responsible", () => {
    expect(canInvite(responsible, target({}))).toBe(true);
    expect(canInvite(responsible, target({ accountType: "shared" }))).toBe(true);
  });

  it("refuses another site, a client-admin and a responsible", () => {
    expect(canInvite(responsible, target({ siteId: "s2" }))).toBe(false);
    expect(canInvite(responsible, target({ isClientAdmin: true }))).toBe(false);
    expect(canInvite(responsible, target({ isResponsible: true }))).toBe(false);
    expect(canInvite(responsible, target({ clientId: "c2" }))).toBe(false);
  });
});

describe("canInvite: other actors and invalid targets", () => {
  it("refuses hosts, shared accounts and unresolved accounts", () => {
    expect(canInvite(host, target({}))).toBe(false);
    expect(canInvite(reception, target({}))).toBe(false);
    expect(canInvite({ kind: "unresolved", userId: "u6", reason: "no_rows" }, target({}))).toBe(false);
  });

  it("refuses combinations the schema refuses", () => {
    expect(canInvite(clientAdmin, target({ siteId: null }))).toBe(false); // N2
    expect(canInvite(clientAdmin, target({ siteId: null, isClientAdmin: true, isResponsible: true }))).toBe(
      false,
    ); // site roles need a site
    expect(canInvite(clientAdmin, target({ accountType: "shared", siteId: null }))).toBe(false);
    expect(canInvite(clientAdmin, target({ accountType: "shared", isClientAdmin: true }))).toBe(false);
  });
});
