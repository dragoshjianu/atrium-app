import "server-only";

import { createClient } from "@supabase/supabase-js";

import { supabaseEnv } from "./env";

// The secret key is used here only, for auth.admin.* (docs/app.md, E10, L4). The client it builds is not
// exported, so no code can read or write a table with it; the migrations also leave service_role no table
// privilege. SUPABASE_SECRET_KEY is server-only (.env.example).
function adminAuth() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("SUPABASE_SECRET_KEY must be set (.env.local)");
  }
  const client = createClient(supabaseEnv().url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client.auth.admin;
}

export type InviteResult =
  | { ok: true; userId: string; created: boolean }
  | { ok: false; code: string | null };

// Sends the invitation email (E3, E4). `created` is true only when this call created the account: GoTrue
// re-sends an invitation to an address whose invitation is pending and returns that existing account,
// ignoring the metadata of the new call, so a fresh nonce tells the two apart (M1).
export async function inviteAccount(email: string): Promise<InviteResult> {
  const nonce = crypto.randomUUID();
  const { data, error } = await adminAuth().inviteUserByEmail(email, { data: { invite_nonce: nonce } });
  if (error !== null) {
    return { ok: false, code: error.code ?? null };
  }
  return { ok: true, userId: data.user.id, created: data.user.user_metadata?.invite_nonce === nonce };
}

// Deletes an auth account this app has just created by invitation, after its rows could not be written
// (E3, L5). Never called for an account `inviteAccount` did not create (M1).
export async function deleteAuthAccount(userId: string): Promise<boolean> {
  const { error } = await adminAuth().deleteUser(userId);
  return error === null;
}
