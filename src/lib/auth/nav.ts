// Navigation and landing page by actor (docs/app.md, L2, L8). Pure, so that Vitest covers them.
// Interface only: the area layouts call notFound() for another actor, and RLS decides.

import type { Actor } from "./actor";

export type NavItem = { href: string; label: "clients" | "home" };

export const PLATFORM_CLIENTS_PATH = "/platform/clients";

// Step 4a builds the /platform area; the /client and /site areas come with steps 4b and 4c (L1), and
// their accounts keep the actor page of B1e until then.
export function navFor(actor: Actor): NavItem[] {
  if (actor.kind === "platform_admin") {
    return [{ href: PLATFORM_CLIENTS_PATH, label: "clients" }];
  }
  return [{ href: "/", label: "home" }];
}

// Where `/` sends the actor, or null to show the actor page there (L2).
export function homeFor(actor: Actor): string | null {
  return actor.kind === "platform_admin" ? PLATFORM_CLIENTS_PATH : null;
}

// The nav item a path belongs to: `/` only exactly, the others with their sub-paths.
export function isActive(item: NavItem, pathname: string): boolean {
  if (item.href === "/") return pathname === "/";
  return pathname === item.href || pathname.startsWith(item.href + "/");
}
