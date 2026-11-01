// Who acts on a visit in the interface (docs/app.md, X1, X2, Y10). Pure, so that Vitest covers it. Interface only:
// it mirrors private.visit_writable and the update policy of unit 6, and RLS stays the enforcement.

import type { Actor } from "@/lib/auth/actor";

export type VisitAccess = {
  siteId: string;
  hostUserId: string;
  createdBy: string;
  cancelledAt: string | null;
  zone: string;
};

// The editors of a visit (private.visit_writable): the client-admin who created it, the site-responsibles of its
// site, its host.
export function isVisitEditor(actor: Actor, visit: VisitAccess): boolean {
  if (actor.kind !== "individual") return false;
  if (actor.isClientAdmin && visit.createdBy === actor.userId) return true;
  if (actor.site === null || actor.site.siteId !== visit.siteId) return false;
  return actor.site.isResponsible || (actor.site.isHost && visit.hostUserId === actor.userId);
}

// X1, X2: the edit, the participants and the cancellations of step 6a, for an editor of an office visit that is not
// cancelled. A gate visit is read-only until step 6d.
export function canEditVisit(actor: Actor, visit: VisitAccess): boolean {
  return visit.cancelledAt === null && visit.zone === "office" && isVisitEditor(actor, visit);
}

// Y10: who chooses the host. A client-admin (for a visit he creates, or one he created) and a site-responsible of
// the site; a host is the host of the visits he creates and cannot change the host of his own visit.
export function canChooseHost(actor: Actor, siteId: string, createdBy: string | null): boolean {
  if (actor.kind !== "individual") return false;
  if (actor.isClientAdmin && (createdBy === null || createdBy === actor.userId)) return true;
  return actor.site !== null && actor.site.siteId === siteId && actor.site.isResponsible;
}

// The site of a new visit (Y10): a client-admin chooses it (`?site=`); the others schedule at their own site.
export function siteChoice(actor: Actor): "choose" | string | null {
  if (actor.kind !== "individual") return null;
  if (actor.isClientAdmin) return "choose";
  if (actor.site !== null && (actor.site.isResponsible || actor.site.isHost)) return actor.site.siteId;
  return null;
}

// The access fields of a visit row as the /visits pages read it.
export function accessOf(visit: {
  site_id: string;
  host_user_id: string;
  created_by: string;
  cancelled_at: string | null;
  type: { zone: string } | null;
}): VisitAccess {
  return {
    siteId: visit.site_id,
    hostUserId: visit.host_user_id,
    createdBy: visit.created_by,
    cancelledAt: visit.cancelled_at,
    zone: visit.type?.zone ?? "office",
  };
}
