// Roles and shared accounts as the /client area shows them (docs/app.md, E8, L9, Q1). Pure, so that Vitest
// covers them.

import { NAME_MAX } from "@/lib/validation/limits";

export const SHARED_KINDS = ["reception", "security"] as const;
export type SharedKind = (typeof SHARED_KINDS)[number];

export type RoleKey = "clientAdmin" | "responsible" | "host" | "hse" | SharedKind;

export function isSharedKind(value: unknown): value is SharedKind {
  return SHARED_KINDS.some((kind) => kind === value);
}

// Q1: a new reception or security account is named after its kind and its site; the name can be edited later
// and does not follow a rename of the site.
export function sharedDisplayName(kindLabel: string, siteName: string): string {
  return `${kindLabel}, ${siteName}`.slice(0, NAME_MAX).trim();
}

// The kinds a site lacks: a site is incomplete while one is missing (E8).
export function missingKinds(rows: readonly { kind: string }[]): SharedKind[] {
  return SHARED_KINDS.filter((kind) => !rows.some((row) => row.kind === kind));
}

// The role badges of an account, in a fixed order.
export function roleKeys(account: {
  isClientAdmin: boolean;
  member: { is_responsible: boolean; is_host: boolean; is_hse: boolean } | null;
  sharedKind: string | null;
}): RoleKey[] {
  const keys: RoleKey[] = [];
  if (account.isClientAdmin) keys.push("clientAdmin");
  if (account.member?.is_responsible) keys.push("responsible");
  if (account.member?.is_host) keys.push("host");
  if (account.member?.is_hse) keys.push("hse");
  if (isSharedKind(account.sharedKind)) keys.push(account.sharedKind);
  return keys;
}
