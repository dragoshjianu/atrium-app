// Who the signed-in account is, from its own rows read under RLS (docs/app.md, B1d).
// Pure: the rows come in, the actor comes out. The database enforces the same rules with
// constraints and triggers (docs/schema/core.md); a combination it should refuse yields "unresolved".

import type { Tables } from "@/lib/supabase/database.types";

export type ActorRows = {
  userId: string;
  platformAdmin: Pick<Tables<"platform_admins">, "user_id"> | null;
  user: Pick<
    Tables<"users">,
    "id" | "client_id" | "account_type" | "is_client_admin" | "display_name"
  > | null;
  siteMembers: Pick<
    Tables<"site_members">,
    "site_id" | "client_id" | "is_responsible" | "is_host" | "is_hse"
  >[];
  sharedAccounts: Pick<Tables<"site_shared_accounts">, "site_id" | "client_id" | "kind">[];
};

export type SiteRoles = {
  siteId: string;
  isResponsible: boolean;
  isHost: boolean;
  isHse: boolean;
};

export type Actor =
  | { kind: "platform_admin"; userId: string }
  | {
      kind: "individual";
      userId: string;
      clientId: string;
      displayName: string;
      isClientAdmin: boolean;
      site: SiteRoles | null;
    }
  | {
      kind: "shared";
      userId: string;
      clientId: string;
      displayName: string;
      siteId: string;
      sharedKind: "reception" | "security";
    }
  | { kind: "unresolved"; userId: string; reason: UnresolvedReason };

export type UnresolvedReason =
  | "no_rows"
  | "platform_admin_and_user"
  | "foreign_rows"
  | "individual_with_shared_rows"
  | "individual_on_several_sites"
  | "individual_without_role"
  | "shared_without_one_site"
  | "shared_with_member_rows"
  | "unknown_account_type"
  | "unknown_shared_kind";

export function resolveActor(rows: ActorRows): Actor {
  const { userId, platformAdmin, user, siteMembers, sharedAccounts } = rows;
  const unresolved = (reason: UnresolvedReason): Actor => ({ kind: "unresolved", userId, reason });

  if (platformAdmin !== null && user !== null) return unresolved("platform_admin_and_user");
  if (platformAdmin !== null) {
    if (siteMembers.length > 0 || sharedAccounts.length > 0) return unresolved("foreign_rows");
    return { kind: "platform_admin", userId };
  }
  if (user === null) {
    return unresolved(siteMembers.length > 0 || sharedAccounts.length > 0 ? "foreign_rows" : "no_rows");
  }
  if (
    siteMembers.some((m) => m.client_id !== user.client_id) ||
    sharedAccounts.some((s) => s.client_id !== user.client_id)
  ) {
    return unresolved("foreign_rows");
  }

  if (user.account_type === "individual") {
    if (sharedAccounts.length > 0) return unresolved("individual_with_shared_rows");
    if (siteMembers.length > 1) return unresolved("individual_on_several_sites");
    const member = siteMembers[0];
    if (member !== undefined && !(member.is_responsible || member.is_host || member.is_hse)) {
      return unresolved("individual_without_role");
    }
    return {
      kind: "individual",
      userId,
      clientId: user.client_id,
      displayName: user.display_name,
      isClientAdmin: user.is_client_admin,
      site:
        member === undefined
          ? null
          : {
              siteId: member.site_id,
              isResponsible: member.is_responsible,
              isHost: member.is_host,
              isHse: member.is_hse,
            },
    };
  }

  if (user.account_type === "shared") {
    if (siteMembers.length > 0) return unresolved("shared_with_member_rows");
    if (sharedAccounts.length !== 1) return unresolved("shared_without_one_site");
    const shared = sharedAccounts[0];
    if (shared.kind !== "reception" && shared.kind !== "security") {
      return unresolved("unknown_shared_kind");
    }
    return {
      kind: "shared",
      userId,
      clientId: user.client_id,
      displayName: user.display_name,
      siteId: shared.site_id,
      sharedKind: shared.kind,
    };
  }

  return unresolved("unknown_account_type");
}
