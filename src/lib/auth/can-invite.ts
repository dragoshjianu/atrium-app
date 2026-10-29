// Who may invite which account (docs/app.md, L5): mirrors the insert policies of unit 8 and N2, N3
// (supabase/migrations/20261028200333_identity_writes.sql). Pure, so that Vitest covers it. It is the
// pre-check before an email leaves; the database stays the enforcement.

import type { Actor } from "./actor";

export type InviteTarget = {
  // null: a new client, created with this account as its first client-admin (create_client).
  clientId: string | null;
  accountType: "individual" | "shared";
  isClientAdmin: boolean;
  siteId: string | null;
  isResponsible: boolean;
};

// Combinations the schema refuses whoever asks.
function isValidTarget(t: InviteTarget): boolean {
  if (t.accountType === "shared" && (t.isClientAdmin || t.isResponsible || t.siteId === null)) return false;
  if (t.siteId === null && t.isResponsible) return false; // site roles need a site (22023)
  if (!t.isClientAdmin && t.siteId === null) return false; // N2: placed on a site
  return true;
}

export function canInvite(actor: Actor, target: InviteTarget): boolean {
  if (!isValidTarget(target)) return false;
  if (actor.kind === "platform_admin") {
    // users_insert: client-admins (individual) of any client; no site_members row for a platform admin.
    return target.isClientAdmin && target.accountType === "individual" && target.siteId === null;
  }
  if (actor.kind !== "individual" || target.clientId !== actor.clientId) return false;
  if (actor.isClientAdmin) return true;
  // N3: a site-responsible invites to its own site, never a client-admin, never responsible.
  return (
    actor.site !== null &&
    actor.site.isResponsible &&
    target.siteId === actor.site.siteId &&
    !target.isClientAdmin &&
    !target.isResponsible
  );
}
