# Permanent Contractors

Status: draft
Last updated: 2026-10-03

## Purpose

A register of permanent contractors: people from outside the company who work at a site day after day and are treated like employees, but have no ATRIUM account. The module keeps who they are, which company employs them, which site they work at and whether they are currently active. Their qualification and certification records are handled by HSE (see docs/modules/hse.md).

## Decided

Only items approved by the owner on 2026-09-20.

- A permanent contractor is a person outside the company whose workplace is the site, day after day, treated like an employee. The only difference for ATRIUM is that they have no ATRIUM account, so they cannot be a host.
- A permanent contractor is not a visitor. They have their own entity (`contractors`), not a row in `visitors`, and the module does not depend on Visitors.
- The module exists in ATRIUM mainly for HSE tracking of the qualifications and certifications of non-employee personnel who work on site.
- The module is optional, like every module.
- Scope: a register plus HSE tracking. No gate, no check-in and no attendance of its own in ATRIUM.
- A contractor has: name, employing company (free text), site, status, start date, end date. No contact data, identity document, phone number or email: the contractor has no account and receives no notifications; HSE reaches the person through the employing company.
- `client-admins` (all sites of their client) and `site-responsibles` (their own site only) create, edit, deactivate and reactivate contractors. Every creation or change is recorded in the core audit log.
- Leaving is a deactivation (status inactive, end date set), not a deletion. An inactive contractor leaves the active register and no longer generates certification expiry alerts. The same person returning is reactivated with their history, as long as the record still exists.
- After a retention period, a scheduled job deletes or anonymizes the record. The duration and the choice between deletion and anonymization are open (see Open questions).
- Before the retention period ends, only `client-admins` can delete a contractor manually, and only an inactive one. The deletion is recorded in the audit log. `site-responsibles` can deactivate but not delete.
- Table ownership: `contractors` and the retention job belong to this module. The certification type catalog, `contractor_hse_records`, the HSE address list and the expiry alert job belong to HSE (see docs/modules/hse.md, Decided and Owned tables).
- Neither module requires the other. Without HSE active, this module is only a register of names; without this module active, the HSE tables about contractors have no subject. The value appears when both are active.

## Proposed (unconfirmed)

- Without this module active, permanent contractors are not recorded in ATRIUM at all; they are not handled as visitors.
- A contractor record belongs to exactly one site, in line with the one-site rule of the access model. Someone who works at two sites of the same client would have one record per site.
- A person previously registered as a visitor and later becoming a permanent contractor gets a new contractor record. No link between the two records is kept and the data is entered again.

## Open questions

1. Retention period for inactive contractors, deletion versus anonymization, and who configures the period (client level with site override, as in Visitors, or otherwise). The storage pattern was decided 2026-10-03 (docs/schema/core.md, Module settings); the period and deletion versus anonymization stay open.
2. How the core audit log treats entries about deleted or anonymized contractors, so that deleting a record also removes the personal data. docs/access-model.md lists the audit log as a core item but does not cover this. -- Closed 2026-10-02: the audit log stores no personal values, only the names of changed columns and plain identifiers, so deleting or anonymizing a contractor leaves nothing personal in it (docs/schema/core.md, Personal data in the audit log).
3. Two contractors with the same name and the same employing company are hard to tell apart in the register; no extra identifier is proposed for now.
4. Muster -- Closed 2026-09-21: contractors active at a site feed Emergency Response's on-site snapshot at declaration; no change to this module's own no-check-in scope. See docs/modules/emergency-response.md. Employees' contribution was closed on 2026-09-23 (see docs/modules/workforce.md).
5. The manual step: HSE receives the expiry alert but cannot edit data in ATRIUM, so a client-admin or a site-responsible enters the change. Revisit if this proves impractical.
6. When the retention job deletes or anonymizes a contractor, what happens to that contractor's records in `contractor_hse_records`, which HSE owns and which reference the contractor: are they deleted or anonymized together with the contractor, and which module triggers it. -- Closed 2026-10-02: they are deleted with the contractor, by `ON DELETE CASCADE` on deletion and explicitly by the anonymizing function; this module triggers it, not HSE (docs/schema/activation.md, Grace period and purge).
7. Legal review before the first client: contractor names and employing companies kept for people who have no account and no channel to be informed or to object; the retention period; the certification data held by HSE.

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | Nothing beyond what a support case requires. |
| client-admins | Create, edit, deactivate and reactivate contractors at all sites of their client. Delete an inactive contractor before the retention period ends. | See other clients' records. |
| site-responsibles | Create, edit, deactivate and reactivate contractors of their own site. | Delete a contractor. Act on contractors of other sites. |
| reception | Nothing related to contractors. | See or edit contractor records. |
| security | Nothing related to contractors. | See or edit contractor records. |
| hosts | Nothing related to contractors. | See or edit contractor records. |

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `contractors` | Register of permanent contractors: name, employing company, status, start and end dates | client, site |

Table names are working names, to be confirmed in the schema session.

## Dependencies

Runs on its own on top of the always-on core (clients, sites, users, audit log). It does not depend on Visitors, Security Management or Compliance. The relationship with HSE is soft in both directions (see Decided). How contractors appear in muster is resolved via Emergency Response (see docs/modules/emergency-response.md); Emergency Response does not depend on this module either.

## Main flows

Not written yet. Candidate flows to detail: register a contractor; deactivate and reactivate; retention and deletion.

## Links

- docs/modules/visitors.md
- docs/modules/workforce.md
- docs/access-model.md
- docs/modules/_template.md
- docs/modules/hse.md
- docs/modules/security-management.md
- docs/modules/compliance.md
