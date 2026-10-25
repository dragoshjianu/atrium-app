import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { resolveActor, type Actor } from "./actor";

// Reads the account's own rows with the user's JWT, under RLS. Each query filters by the account's
// id, because some groups may read other rows of these tables (a client admin, a platform admin).
export async function getActor(supabase: SupabaseClient<Database>, userId: string): Promise<Actor> {
  const [platformAdmin, user, siteMembers, sharedAccounts] = await Promise.all([
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase
      .from("users")
      .select("id, client_id, account_type, is_client_admin, display_name")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("site_members")
      .select("site_id, client_id, is_responsible, is_host, is_hse")
      .eq("user_id", userId),
    supabase.from("site_shared_accounts").select("site_id, client_id, kind").eq("user_id", userId),
  ]);
  for (const result of [platformAdmin, user, siteMembers, sharedAccounts]) {
    if (result.error !== null) {
      throw new Error(`actor query failed: ${result.error.code} ${result.error.message}`);
    }
  }
  return resolveActor({
    userId,
    platformAdmin: platformAdmin.data,
    user: user.data,
    siteMembers: siteMembers.data ?? [],
    sharedAccounts: sharedAccounts.data ?? [],
  });
}
