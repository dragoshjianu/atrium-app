import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getTranslations } from "next-intl/server";

import type { Actor } from "@/lib/auth/actor";
import { canInvite } from "@/lib/auth/can-invite";
import type { Database } from "@/lib/supabase/database.types";
import { E, type ErrorKey } from "@/lib/validation/errors";

import { inviteAndCreate } from "./invite";
import { sharedDisplayName, type SharedKind } from "./roles";

// The reception or security account of a site (docs/app.md, E8, L5, M1, Q1): the pre-check with the caller's
// JWT, the invitation, then create_shared_account with that JWT. The account is named after its kind and the site.
export async function inviteSharedAccount(
  supabase: SupabaseClient<Database>,
  actor: Actor,
  site: { id: string; name: string },
  kind: SharedKind,
  email: string,
): Promise<{ ok: true } | { ok: false; key: ErrorKey }> {
  if (actor.kind !== "individual") {
    return { ok: false, key: E.forbidden };
  }
  const target = { clientId: actor.clientId, accountType: "shared", isClientAdmin: false, siteId: site.id, isResponsible: false } as const;
  if (!canInvite(actor, target)) {
    return { ok: false, key: E.forbidden };
  }
  const t = await getTranslations("client.roles");
  const displayName = sharedDisplayName(t(kind), site.name);
  const result = await inviteAndCreate(email, (userId) =>
    supabase.rpc("create_shared_account", {
      p_user_id: userId,
      p_client_id: actor.clientId,
      p_site_id: site.id,
      p_kind: kind,
      p_display_name: displayName,
    }),
  );
  return result.ok ? { ok: true } : result;
}
