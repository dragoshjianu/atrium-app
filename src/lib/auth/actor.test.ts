import { describe, expect, it } from "vitest";

import { resolveActor, type ActorRows } from "./actor";

// Ids follow the seed (supabase/seed.sql): e001 platform admin, e011 client-admin A,
// e024 reception A1 (shared account), e042 host B1.
const CLIENT_A = "5eed0000-0000-0000-0000-00000000c00a";
const CLIENT_B = "5eed0000-0000-0000-0000-00000000c00b";
const SITE_A1 = "5eed0000-0000-0000-0000-00000000d0a1";
const SITE_B1 = "5eed0000-0000-0000-0000-00000000d0b1";

const none = (userId: string): ActorRows => ({
  userId,
  platformAdmin: null,
  user: null,
  siteMembers: [],
  sharedAccounts: [],
});

const individual = (userId: string, clientId: string, isClientAdmin: boolean) => ({
  id: userId,
  client_id: clientId,
  account_type: "individual",
  is_client_admin: isClientAdmin,
  display_name: "Person",
});

describe("resolveActor", () => {
  it("resolves the platform admin from its platform_admins row", () => {
    const id = "5eed0000-0000-0000-0000-00000000e001";
    expect(resolveActor({ ...none(id), platformAdmin: { user_id: id } })).toEqual({
      kind: "platform_admin",
      userId: id,
    });
  });

  it("resolves a client admin without a site", () => {
    const id = "5eed0000-0000-0000-0000-00000000e011";
    expect(resolveActor({ ...none(id), user: individual(id, CLIENT_A, true) })).toEqual({
      kind: "individual",
      userId: id,
      clientId: CLIENT_A,
      displayName: "Person",
      isClientAdmin: true,
      site: null,
    });
  });

  it("resolves a host with its one site", () => {
    const id = "5eed0000-0000-0000-0000-00000000e042";
    const actor = resolveActor({
      ...none(id),
      user: individual(id, CLIENT_B, false),
      siteMembers: [
        { site_id: SITE_B1, client_id: CLIENT_B, is_responsible: false, is_host: true, is_hse: false },
      ],
    });
    expect(actor).toMatchObject({
      kind: "individual",
      isClientAdmin: false,
      site: { siteId: SITE_B1, isResponsible: false, isHost: true, isHse: false },
    });
  });

  it("resolves a shared reception account with its site", () => {
    const id = "5eed0000-0000-0000-0000-00000000e024";
    const actor = resolveActor({
      ...none(id),
      user: { ...individual(id, CLIENT_A, false), account_type: "shared" },
      sharedAccounts: [{ site_id: SITE_A1, client_id: CLIENT_A, kind: "reception" }],
    });
    expect(actor).toEqual({
      kind: "shared",
      userId: id,
      clientId: CLIENT_A,
      displayName: "Person",
      siteId: SITE_A1,
      sharedKind: "reception",
    });
  });

  it("does not resolve an account with no rows", () => {
    expect(resolveActor(none("x"))).toEqual({ kind: "unresolved", userId: "x", reason: "no_rows" });
  });

  it("does not resolve combinations the schema refuses", () => {
    const id = "y";
    const member = { site_id: SITE_A1, client_id: CLIENT_A, is_responsible: true, is_host: false, is_hse: false };
    const shared = { site_id: SITE_A1, client_id: CLIENT_A, kind: "security" };
    const reason = (rows: Partial<ActorRows>) => {
      const actor = resolveActor({ ...none(id), ...rows });
      return actor.kind === "unresolved" ? actor.reason : actor.kind;
    };
    expect(reason({ platformAdmin: { user_id: id }, user: individual(id, CLIENT_A, false) })).toBe(
      "platform_admin_and_user",
    );
    expect(reason({ platformAdmin: { user_id: id }, siteMembers: [member] })).toBe("foreign_rows");
    expect(reason({ siteMembers: [member] })).toBe("foreign_rows");
    expect(reason({ user: individual(id, CLIENT_B, false), siteMembers: [member] })).toBe("foreign_rows");
    expect(reason({ user: individual(id, CLIENT_A, false), sharedAccounts: [shared] })).toBe(
      "individual_with_shared_rows",
    );
    expect(
      reason({ user: individual(id, CLIENT_A, false), siteMembers: [member, { ...member, site_id: "s2" }] }),
    ).toBe("individual_on_several_sites");
    expect(
      reason({ user: individual(id, CLIENT_A, false), siteMembers: [{ ...member, is_responsible: false }] }),
    ).toBe("individual_without_role");
    const sharedUser = { ...individual(id, CLIENT_A, false), account_type: "shared" };
    expect(reason({ user: sharedUser })).toBe("shared_without_one_site");
    expect(reason({ user: sharedUser, sharedAccounts: [shared, { ...shared, kind: "reception" }] })).toBe(
      "shared_without_one_site",
    );
    expect(reason({ user: sharedUser, sharedAccounts: [shared], siteMembers: [member] })).toBe(
      "shared_with_member_rows",
    );
    expect(reason({ user: sharedUser, sharedAccounts: [{ ...shared, kind: "other" }] })).toBe(
      "unknown_shared_kind",
    );
    expect(reason({ user: { ...individual(id, CLIENT_A, false), account_type: "other" } })).toBe(
      "unknown_account_type",
    );
    expect(reason({ user: sharedUser, sharedAccounts: [shared] })).toBe("shared");
  });
});
