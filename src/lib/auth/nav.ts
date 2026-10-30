// Navigation and landing page by actor (docs/app.md, L2, L8). Pure, so that Vitest covers them.
// Interface only: the area layouts call notFound() for another actor, and RLS decides.

import type { Actor } from "./actor";

export type NavItem = { href: string; label: "clients" | "accounts" | "sites" | "home" };

export const PLATFORM_CLIENTS_PATH = "/platform/clients";
export const CLIENT_ACCOUNTS_PATH = "/client/accounts";
export const CLIENT_SITES_PATH = "/client/sites";
export const SITE_ACCOUNTS_PATH = "/site/accounts";

// A client-admin of the client (the /client area, L2).
export function isClientAdmin(actor: Actor): boolean {
  return actor.kind === "individual" && actor.isClientAdmin;
}

// A site-responsible who is not a client-admin (the /site area, T2): a client-admin manages his site from /client.
export function isSiteResponsible(actor: Actor): boolean {
  return actor.kind === "individual" && !actor.isClientAdmin && actor.site !== null && actor.site.isResponsible;
}

// Steps 4a to 4c build the /platform, /client and /site areas (L1); the other accounts keep the actor page of B1e.
export function navFor(actor: Actor): NavItem[] {
  if (actor.kind === "platform_admin") {
    return [{ href: PLATFORM_CLIENTS_PATH, label: "clients" }];
  }
  if (isClientAdmin(actor)) {
    return [
      { href: CLIENT_ACCOUNTS_PATH, label: "accounts" },
      { href: CLIENT_SITES_PATH, label: "sites" },
    ];
  }
  if (isSiteResponsible(actor)) {
    return [{ href: SITE_ACCOUNTS_PATH, label: "accounts" }];
  }
  return [{ href: "/", label: "home" }];
}

// Where `/` sends the actor, or null to show the actor page there (L2).
export function homeFor(actor: Actor): string | null {
  if (actor.kind === "platform_admin") return PLATFORM_CLIENTS_PATH;
  if (isClientAdmin(actor)) return CLIENT_ACCOUNTS_PATH;
  if (isSiteResponsible(actor)) return SITE_ACCOUNTS_PATH;
  return null;
}

// The nav item a path belongs to: `/` only exactly, the others with their sub-paths.
export function isActive(item: NavItem, pathname: string): boolean {
  if (item.href === "/") return pathname === "/";
  return pathname === item.href || pathname.startsWith(item.href + "/");
}
