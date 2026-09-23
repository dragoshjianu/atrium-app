# Workforce

Status: draft
Last updated: 2026-09-23

## Purpose

A register of the client's own employees at each site, kept so that they can be included in an emergency muster. It records who works at which site and whether they are currently active. It does not track attendance, shifts, training or access.

## Decided

Only items approved by the owner on 2026-09-22 and 2026-09-23.

Scope

- An employee is a person employed by the client who works at a site. Employees are distinct from visitors (see docs/modules/visitors.md) and from permanent contractors (see docs/modules/permanent-contractors.md).
- The module is optional, like every module.
- Scope: a register plus a contribution to the Emergency Response muster snapshot. No gate, no check-in, no attendance, no shifts and no presence tracking of its own in ATRIUM.
- HSE and Compliance tracking for employees (training matrices, refreshers, attestations) is out of scope for now and stays deferred in docs/modules/hse.md and docs/modules/compliance.md.
- An employee record belongs to exactly one site.

Source of the register

- ATRIUM keeps its own register. Every record has a `source` (manual, csv or sync) and an optional `external_id`.
- Initially, records are created manually or by CSV import. Synchronization with an external HR or directory system is a later adapter and is not built now.
- Records with source sync are not edited in ATRIUM; changes, including deactivation, come from the source.

Record content

- An employee record has: full name, site, status, start date, end date, department or team (free text, optional), `external_id` (optional; required when source is sync), `source`, and an optional link to a user account.
- No email, phone number, photo, identity document, date of birth, job title, emergency contact or shift schedule is stored. Fields outside this list that arrive through an import or a future sync are discarded at import time.
- An employee record can be linked to at most one user account, and a user account to at most one employee record. The link is optional; by default employees are data only and have no account. The linked account must belong to the same client, and, if it is an individual site account, to the same site as the record.
- Workforce sends no notifications. Notifications to hosts are sent by Visitors to the host's user account. Choosing a host for a visit uses user accounts, not the Workforce register, so Visitors does not depend on this module.

Lifecycle

- Leaving is a deactivation (status inactive, end date set), not a deletion. The same person returning is reactivated with their history, as long as the record still exists.
- After a retention period, a scheduled job deletes or anonymizes the record. The duration and the choice between deletion and anonymization are open (see Open questions).
- Before the retention period ends, only client-admins can delete an employee manually, and only an inactive one.
- Every creation, change, deactivation, deletion and CSV import is recorded in the core audit log. The granularity of import entries (one summary entry or one per row) is left to the schema session.

Muster

- When a muster is declared at a site, employees active at that site feed the Emergency Response snapshot. They are marked in the snapshot as roster, not presence: being on the list does not mean the person is on site. Whoever conducts the roll-call marks those who are absent as not on site.
- Presence integration (access control or time and attendance systems) is a later adapter and is not built now.
- For the closed muster record, the department, when present, fills the company-or-host column (see docs/modules/emergency-response.md).

## Proposed (unconfirmed)

- A CSV import only creates and updates records; it never deactivates an employee who is missing from the file. Matching on re-import uses `external_id` when present.
- A person who was a permanent contractor or a visitor and becomes an employee gets a new employee record. No link between the records is kept.
- The exact label for "roster, not presence" in the snapshot, and whether it is shown per person or per group.

## Open questions

1. Retention period for inactive employees, deletion versus anonymization, and who configures the period (client level with site override, as in Visitors and Permanent Contractors, or otherwise).
2. How the core audit log treats entries about deleted or anonymized employees (same question as docs/access-model.md, open question 5).
3. Legal review before the first client: employee names and departments kept for people who may have no account; the retention period; the import process.
4. Sync adapter: which sources (for example Microsoft Entra ID, SCIM, an HR system), and how deactivations and deletions in the source are handled.
5. Presence adapter: whether and how attendance or access-control data could replace the roster in the muster snapshot.
6. Whether site-responsibles should also be allowed to import CSV for their own site. Revisit if concentrating import at client-admins becomes a burden for clients with many sites.
7. Two employees with the same name at the same site and no `external_id` are hard to tell apart.
8. A phone number or other contact channel for reaching missing people during a muster is not stored here. It belongs to docs/modules/emergency-response.md, open question 3, and would apply to every population, not only employees.

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | Nothing beyond what a support case requires. |
| client-admins | Configure the module. Create, edit, deactivate and reactivate employees at all sites of their client. Import CSV. Link an employee to a user account. Delete an inactive employee before the retention period ends. | Edit records with source sync. See other clients' records. |
| site-responsibles | Create, edit, deactivate and reactivate employees of their own site. Read the register of their own site. Link an employee of their own site to a user account. | Import CSV. Delete an employee. Edit records with source sync. Act on other sites. |
| reception | Nothing related to the register. Employees appear to them only as part of an open muster (see docs/modules/emergency-response.md). | See or edit the register. |
| security | Nothing related to the register. Employees appear to them only as part of an open muster (see docs/modules/emergency-response.md). | See or edit the register. |
| hosts | Nothing related to the register. | See or edit the register, including their own record. |

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `employees` | Register of employees: name, department, site, status, start and end dates, source, external_id | client, site, user (optional) |

Table names are working names, to be confirmed in the schema session.

## Dependencies

Runs on its own on top of the always-on core (clients, sites, users, audit log). It does not depend on any other module, and no other module depends on it. Emergency Response reads it when both are active (see docs/modules/emergency-response.md). HSE and Compliance have no relationship with it for now.

## Main flows

Not written yet. Candidate flows to detail: add an employee manually; import CSV; deactivate and reactivate; link to a user account; retention and deletion.

## Links

- docs/modules/emergency-response.md
- docs/modules/permanent-contractors.md
- docs/modules/visitors.md
- docs/modules/hse.md
- docs/modules/compliance.md
- docs/access-model.md
- docs/modules/_template.md
