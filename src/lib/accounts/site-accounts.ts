// The accounts of a site as its site-responsible manages them in the /site area (docs/app.md, T3, T5). Mirrors
// N3 of unit 8 (supabase/migrations/20261028200333_identity_writes.sql): a site-responsible edits the accounts
// of his site that are not client-admins, and the member rows that are not responsible, so neither another
// responsible nor his own. Pure, so that Vitest covers it. Interface only; RLS decides.

import { isSharedKind } from "./roles";

export type SiteAccount = {
  isClientAdmin: boolean;
  member: { is_responsible: boolean } | null;
  sharedKind: string | null;
};

export function editableOnSite(account: SiteAccount): boolean {
  if (account.isClientAdmin) return false;
  if (account.member !== null) return !account.member.is_responsible;
  return isSharedKind(account.sharedKind);
}
