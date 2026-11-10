// Navigation and landing page by actor (docs/app.md, L2, L8). Pure, so that Vitest covers them.
// Interface only: the area layouts call notFound() for another actor, and RLS decides.

import type { Actor } from "./actor";

export type NavItem = {
  href: string;
  label:
    | "visits"
    | "arrivals"
    | "approvals"
    | "clients"
    | "accounts"
    | "sites"
    | "visitTypes"
    | "refusalReasons"
    | "settings"
    | "privacyNotice"
    | "home";
};

export const PLATFORM_CLIENTS_PATH = "/platform/clients";
export const CLIENT_ACCOUNTS_PATH = "/client/accounts";
export const CLIENT_SITES_PATH = "/client/sites";
export const CLIENT_VISIT_TYPES_PATH = "/client/visit-types";
export const CLIENT_REFUSAL_REASONS_PATH = "/client/refusal-reasons";
export const CLIENT_SETTINGS_PATH = "/client/settings";
export const SITE_ACCOUNTS_PATH = "/site/accounts";
export const SITE_SETTINGS_PATH = "/site/settings";
export const CLIENT_PRIVACY_NOTICE_PATH = "/client/privacy-notice";
export const VISITS_PATH = "/visits";
export const ARRIVALS_PATH = "/arrivals";
export const APPROVALS_PATH = "/approvals";

// A client-admin of the client (the /client area, L2).
export function isClientAdmin(actor: Actor): boolean {
  return actor.kind === "individual" && actor.isClientAdmin;
}

// A site-responsible who is not a client-admin (the /site area, T2): a client-admin manages his site from /client.
export function isSiteResponsible(actor: Actor): boolean {
  return actor.kind === "individual" && !actor.isClientAdmin && actor.site !== null && actor.site.isResponsible;
}

// The three groups that schedule visits (Y4): client-admins, and the site-responsibles and hosts of a site.
export function canScheduleVisits(actor: Actor): boolean {
  if (actor.kind !== "individual") return false;
  return actor.isClientAdmin || (actor.site !== null && (actor.site.isResponsible || actor.site.isHost));
}

// The reception account of a site.
export function isReception(actor: Actor): boolean {
  return actor.kind === "shared" && actor.sharedKind === "reception";
}

// The board of the day (J8): reception, and site-responsibles who are not client-admins.
export function canUseArrivals(actor: Actor): boolean {
  return isReception(actor) || isSiteResponsible(actor);
}

// The approvals of a host (J12): individual accounts with is_host on their site, client-admins included.
export function canApprove(actor: Actor): boolean {
  return actor.kind === "individual" && actor.site !== null && actor.site.isHost;
}

const APPROVALS: NavItem = { href: APPROVALS_PATH, label: "approvals" };

// Steps 4a to 4d build the /platform, /client and /site areas (L1, U1), step 6a the /visits area (Y4, X13) and step
// 6b the board, the approvals and the privacy notice (J8, J12, K10); the other accounts keep the actor page of B1e.
export function navFor(actor: Actor): NavItem[] {
  if (actor.kind === "platform_admin") {
    return [{ href: PLATFORM_CLIENTS_PATH, label: "clients" }];
  }
  if (isClientAdmin(actor)) {
    return [
      { href: VISITS_PATH, label: "visits" },
      { href: CLIENT_ACCOUNTS_PATH, label: "accounts" },
      { href: CLIENT_SITES_PATH, label: "sites" },
      { href: CLIENT_VISIT_TYPES_PATH, label: "visitTypes" },
      { href: CLIENT_REFUSAL_REASONS_PATH, label: "refusalReasons" },
      { href: CLIENT_SETTINGS_PATH, label: "settings" },
      { href: CLIENT_PRIVACY_NOTICE_PATH, label: "privacyNotice" },
      ...(canApprove(actor) ? [APPROVALS] : []),
    ];
  }
  if (isSiteResponsible(actor)) {
    return [
      { href: VISITS_PATH, label: "visits" },
      { href: ARRIVALS_PATH, label: "arrivals" },
      ...(canApprove(actor) ? [APPROVALS] : []),
      { href: SITE_ACCOUNTS_PATH, label: "accounts" },
      { href: SITE_SETTINGS_PATH, label: "settings" },
    ];
  }
  if (canScheduleVisits(actor)) {
    return [{ href: VISITS_PATH, label: "visits" }, ...(canApprove(actor) ? [APPROVALS] : [])];
  }
  if (isReception(actor)) {
    return [{ href: ARRIVALS_PATH, label: "arrivals" }];
  }
  return [{ href: "/", label: "home" }];
}

// Where `/` sends the actor, or null to show the actor page there (L2).
export function homeFor(actor: Actor): string | null {
  if (actor.kind === "platform_admin") return PLATFORM_CLIENTS_PATH;
  if (isClientAdmin(actor)) return CLIENT_ACCOUNTS_PATH;
  if (isSiteResponsible(actor)) return SITE_ACCOUNTS_PATH;
  if (canScheduleVisits(actor)) return VISITS_PATH;
  if (isReception(actor)) return ARRIVALS_PATH;
  return null;
}

// The nav item a path belongs to: `/` only exactly, the others with their sub-paths.
export function isActive(item: NavItem, pathname: string): boolean {
  if (item.href === "/") return pathname === "/";
  return pathname === item.href || pathname.startsWith(item.href + "/");
}
