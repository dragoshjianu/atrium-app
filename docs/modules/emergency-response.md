# Emergency Response

Status: draft
Last updated: 2026-09-23

## Purpose

Coordinates a muster (roll-call) when an emergency is declared: builds an instant on-site list from the registries of active modules, lets the person conducting the roll-call mark each person's status, and keeps a standalone record of the event once closed.

## Decided

Only items approved by the owner on 2026-09-21.

Scope and dependencies

- Emergency Response does not require any other module to be active. It reads a snapshot from whichever modules are active at the moment of declaration (Visitors, Permanent Contractors and Workforce); a module that is off simply contributes nothing to the snapshot.
- The module owns the muster event and the roll-call, not the source people or their registries. Source modules keep owning their own data; Emergency Response only reads and copies it once, at declaration/closure time.

Muster mechanics

- A muster is opened by declaring an emergency at a site and closed once the roll-call is complete. One open muster per site at a time (assumption; revisit if multi-zone musters are needed).
- The on-site list is an instantaneous snapshot taken at declaration, not a continuously maintained presence table. Visitors contributes participants who have checked in and not checked out; a participant checked out automatically at the cut-off is still included if their visit window had not ended yet at declaration time (this narrows the "everyone appears departed" limitation in docs/modules/visitors.md, Known limits, for muster purposes only, without changing Visitors' own status or `checkout_method`). Permanent Contractors contributes contractors whose status is active at the site. Workforce contributes employees whose status is active at the site, marked in the snapshot as roster, not presence (see docs/modules/workforce.md).
- Whoever conducts the roll-call marks each person on the snapshot, and can add a person found on site who is not on the snapshot. Exact status values are Proposed below.
- On closing a muster, a standalone record is written: for each person, name, source module, company, host or department (for Workforce) where the source provides it, roll-call result, plus site and the muster's open/close times. This record does not reference or depend on the source row and survives deletion or anonymization of the source registry entry. Its own retention period is open (see Open questions).
- Declaring an emergency and conducting the roll-call, per site: site-responsibles, reception and security. client-admins configure the module and can read and export closed musters for all sites of their client; they do not declare or conduct. site-responsibles can read musters of their own site only, with no export -- a restriction specific to this module, not carried over from Visitors, which does not address site-responsibles' export access at all. hosts and platform_admins (beyond support access) have no muster role.
- While a muster is open, it is available to whoever is conducting it as a live view and as a printable/downloadable snapshot, since connectivity at the site cannot be assumed during an actual emergency.
- No special evacuation needs or emergency contact data is collected or stored by this module. This matches the existing exclusion in docs/modules/visitors.md (Decided) and is left as a possible future, separate addition requiring its own review (see Open questions).

## Proposed (unconfirmed)

- Table names: `musters` (the event) and `muster_entries` (the closed snapshot). Working names, to be confirmed in the schema session.
- Roll-call result values: accounted for / not on site / added manually (unidentified). Exact labels open.
- Whether client-admins can also declare/close a muster remotely (not just read/export after the fact) is not settled; current Decided text gives them read+export only.

## Open questions

1. Retention period for closed muster records, and who configures it (client-level default with site override, as in Visitors and Permanent Contractors, or otherwise).
2. Legal review before the first client: same bucket as the other reviews already flagged (NDA, blacklist reason, contractor data), for names and company/host data retained in muster records for people who may have no account and no channel to be informed or to object.
3. Special evacuation needs and emergency contact data: out of scope for now (see Decided); whether and how to add them later, and under what legal basis, is unresolved.
4. Workforce's contribution -- Closed 2026-09-23: employees active at the site feed the snapshot, marked as roster, not presence. See docs/modules/workforce.md.
5. Whether more than one muster can be open per site at the same time (e.g. by zone) is assumed no; revisit if needed.

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | Nothing beyond what a support case requires. |
| client-admins | Configure the module. Read all musters (open and closed) at all sites of their client. Export closed musters. | Declare or close a muster, or conduct a roll-call. See other clients. |
| site-responsibles | Declare and close a muster, conduct the roll-call, at their own site. Read musters (open and closed) of their own site. | Export musters. Act on musters of other sites. |
| reception | Declare and close a muster, conduct the roll-call, at their own site. See the live on-site list while a muster is open. | Export musters. Read closed musters. Act at other sites. |
| security | Declare and close a muster, conduct the roll-call, at their own site. See the live on-site list while a muster is open, without contact data (same as their existing Visitors access). | Export musters. Read closed musters. Act at other sites. |
| hosts | Nothing related to Emergency Response. | Declare, conduct, or see any muster. |

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `musters` | The muster event: site, declared_at, declared_by, closed_at, closed_by | client, site |
| `muster_entries` | Closed snapshot of one person: source module, name, company, host or department, roll-call result, recorded_at | muster |

Table names are working names, to be confirmed in the schema session.

## Dependencies

Emergency Response does not depend on any other module to be active. It reads a snapshot from Visitors (always active), Permanent Contractors and Workforce (active only if enabled); none of the three is required for Emergency Response itself to run.

## Main flows

Not written yet. Candidate flows to detail: declare an emergency and build the snapshot; conduct the roll-call including adding an unidentified person; close the muster and write the record; read/export closed musters (client-admins).

## Links

- docs/modules/visitors.md
- docs/modules/permanent-contractors.md
- docs/modules/workforce.md
- docs/access-model.md
- docs/modules/_template.md
