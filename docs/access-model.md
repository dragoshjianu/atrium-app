# Access model

Status: draft
Last updated: 2026-10-14

## Purpose

Defines who can do what across ATRIUM: the group model, how users are assigned to clients and sites, and where the boundary sits between the platform core (always-on) and the optional modules. Detailed per-module permissions are defined in each module's own sheet; this document sets the shared model those sheets build on.

## Decided

Only items approved by the owner. Unless an item carries its own date, the approval date is 2026-09-20.

Platform core vs. modules

- Core platform (always-on, not part of any module, cannot be disabled per client): `clients`, `sites` (identity: name, address, time zone, client), users, site membership, module activation per client, audit log. Every module depends on these; none of them may live inside an optional module, or disabling that module would break every other module's authorization.
- Site-level behavioral settings (automatic check-out time, working hours, document retention, and similar) are owned by the module that uses them, not by the core. Each such setting has a client-level value with an optional site-level override. A retention can only be shortened by the override, never lengthened; wall-clock times and waiting periods are overridden freely within the module's limits (changed 2026-10-03; storage in docs/schema/core.md, Module settings).
- The site time zone is part of the site identity in the core (decided 2026-09-23): a required IANA time zone name per site (for example Europe/Brussels). Site-local times (automatic check-out, working hours, muster timestamps) are interpreted in it. How timestamps are stored was decided 2026-09-29 (docs/schema/core.md, Timestamps).
- Site Governance is not a module (decided 2026-09-23). No content was found that is broader than one operational module and is neither core nor already owned by the module that uses it. The modules are therefore Visitors, Permanent Contractors, Workforce, HSE, Security Management, Compliance and Emergency Response. Content shared across modules becomes core only through an explicit decision; a new need is logged in BACKLOG.md as an idea (status proposed), see IDEA-010 for the site structure (zones, assembly points).
- The module named "Security" is renamed to Security Management, to avoid clashing with the `security` group below.
- Visitors is mandatory: it is always active for every client and cannot be deactivated (decided 2026-09-23). Every other module is optional and activated per client.
- Module activation (decided 2026-09-23): only `platform_admins` activate and deactivate the optional modules for a client. `client-admins` can see which modules are active for their client, read only; the other accounts of the client see only which optional modules are active, read only (changed 2026-10-14, Sprint 3, unit 3); no other group changes activation. This is account configuration, not access to client data. Every activation and deactivation is recorded in the core audit log. Visitors cannot be deactivated. Self-service activation by `client-admins` is logged as IDEA-012 (proposed). What deactivation and reactivation do to a module's data is decided in docs/schema/activation.md (closes question 7).
- Feature activation (decided 2026-09-30): each feature in the registry names who toggles it: `platform_admins` (per client), `client-admins` (per client) or `site-responsibles` (per site). This does not change module activation above. The registry is empty in v1 (docs/schema/activation.md).

Groups

- `platform_admins`: the developer/operator, global, outside any client. Access to all data, strictly for support; limits are contractual.
- `client-admins`: at the client level, not per site; at least one per client (changed 2026-09-29 from "one per client", docs/schema/core.md). Administers global settings for all of the client's sites.
- `site-responsibles`: individual account, assigned to exactly one site.
- `hosts`: individual account, assigned to exactly one site. A person can be both a site-responsible and a host on their one site.
- `reception`: a shared, functional account (dedicated email/login), exactly one per site. Not tied to a named individual; whoever is on duty uses it.
- `security`: a shared, functional account (dedicated email/login), exactly one per site. Same pattern as reception.
- `hse`: individual account, assigned to exactly one site; not shared, unlike `reception`/`security` (decided 2026-09-28, docs/modules/hse.md).

Assignment rules

- A client can have several sites; a site belongs to exactly one client.
- A site can have several site-responsibles, each assigned to exactly one site.
- A site can have several hosts, each assigned to exactly one site. A site-responsible can also be a host, on their own site.
- A site can have several `hse` accounts, each assigned to exactly one site, individual and not shared (decided 2026-09-28, docs/modules/hse.md).
- A site has exactly one `reception` account and exactly one `security` account.
- Every individual account (site-responsibles, hosts, hse) is tied to exactly one site. No cross-subgroup, no multi-site exceptions. On that one site the individual roles can be combined: "no cross-subgroup" rules out roles on different sites, not combining roles on one site (clarified 2026-09-29, docs/schema/core.md).
- The schema of accounts and site membership (`users`, `site_members`, `site_shared_accounts`, `platform_admins`, `support_access_sessions`) is decided in docs/schema/core.md (2026-09-29).

Groups x modules matrix

- The matrix in the section below is approved (decided 2026-09-23) as a summary of the module sheets, which stay authoritative for details. It includes a column for module activation, which is a core action rather than a module.

## Proposed (unconfirmed)

None. The `site_members` proposal was decided 2026-09-29 in an extended form (adds `is_hse`, `client_id` and `account_type`; `reception`/`security` live in `site_shared_accounts`), see docs/schema/core.md.

## Open questions

1. Site Governance's exact scope (which site-profile/policy content it owns) was deferred to its own sheet. -- Closed 2026-09-23: Site Governance is not a module, see Decided.
2. Audit granularity for `reception`/`security`: actions are attributed to the shared site account, not to a named staff member. If finer tracking is wanted later (for example an optional free-text "operator" field), it is a candidate for BACKLOG, not a blocker here.
3. How `client-admins` is scoped in Supabase auth/RLS relative to `platform_admins` and site-level accounts is left to the schema session. -- Closed 2026-10-03: the flag `users.is_client_admin`, read by `is_client_admin()`; client-admin rights filter on `client_id` only, never on `site_id`, and combine with any site role the same account holds; `platform_admins` reach client data only through `has_support_access(client_id)`. See docs/schema/core.md, Client-admin scope.
4. Can Visitors be deactivated for a client, or is it only active by default? Permanent Contractors and the contractor part of HSE work without Visitors, so a client could use only those modules. This also settles how module dependencies are enforced when activating or deactivating modules (see docs/modules/hse.md, Dependencies). -- Closed 2026-09-23: Visitors is always active and cannot be deactivated, see Decided; deactivation is logged as IDEA-011. Every dependency on Visitors is therefore always satisfied.
5. How the core audit log treats entries that contain personal data of people whose records are deleted or anonymized (raised by docs/modules/permanent-contractors.md, open question 2). -- Closed 2026-10-02: the audit log holds personal data only as plain identifiers, never as values, and keeps entries 24 months; see docs/schema/core.md, Personal data in the audit log.
6. Which group activates and deactivates the optional modules for a client? Module activation is part of the core, but the groups x modules matrix has no row for it. Raised 2026-09-23. -- Closed 2026-09-23: only `platform_admins` activate and deactivate the optional modules for a client; `client-admins` see the activation state, read only. See Decided.
7. What happens to a module's data when the module is deactivated for a client (kept, hidden or deleted), and what does reactivation restore? Raised 2026-09-23. -- Closed 2026-09-30: see docs/schema/activation.md, Module deactivation and reactivation; the grace period length and cross-module data stay with Sprint 2, task 4 (both decided 2026-10-02, docs/schema/activation.md, Grace period and purge).

## Groups x modules

Approved 2026-09-23 (see Decided); the hse row and the HSE cells for reception/security were added 2026-09-28. This matrix is a summary: the module sheets are authoritative for details.

| Group | Visitors | Permanent Contractors | Workforce | HSE | Security Management | Compliance | Emergency Response | Core: module activation |
|---|---|---|---|---|---|---|---|---|
| platform_admins | Support (all data, contractual; the document number only directly in the database, never in an interface) | Support | Support | Support | Support | Support | Support | Activate and deactivate optional modules (not Visitors) |
| client-admins | Config; read all visits of the client; pre-register office-zone visits at any site, edit and cancel their own (IDEA-016); anonymize or delete a visitor; export; search by document number (number never shown) | Manage contractors, all sites (incl. delete inactive) | Configure module; manage employees, all sites (incl. CSV import, delete inactive, link to account) | Configure inductions/certifications; manage certification catalog, HSE address list, warning period; enter/edit contractor certifications, all sites | Manage blacklist | Configure NDA text/version; see all acceptance records | Configure module settings; read musters (open and closed), export closed musters, all sites | See active modules, read only |
| site-responsibles | Manage (own site) | Manage contractors, own site (no delete) | Manage employees, own site (incl. link to account; no import, no delete) | See status, no edit (visitors); enter/edit contractor certifications, own site | Notified only, no edit | See status, no edit | Declare and close a muster, conduct roll-call, own site; read musters of own site, no export | - |
| hosts | Own visits | - | - | - | - | - | - | - |
| reception | Manage (office zone) | - | - | See induction/certification status | None (automatic gate, invisible) | Present NDA gate | Declare and close a muster, conduct roll-call, own site; see live on-site list during an open muster | - |
| security | Manage (gate) | - | - | See induction/certification status | None (automatic gate, invisible) | Present NDA gate | Declare and close a muster, conduct roll-call, own site; see live on-site list during an open muster, no contact data (same as Visitors) | - |
| hse | - | - | - | Deliver and validate induction on site, own site | - | - | - | - |

Note: Security Management differs from Compliance. Its blacklist gate is automatic and runs server-side, so reception and security present nothing, and a blocked check-in looks to them like any other check-in failure (docs/modules/security-management.md). HSE is the same way as of 2026-09-28: reception and security see induction/certification status but present nothing, since HSE staff deliver and validate induction on site in advance (docs/modules/hse.md, Decided).

Note: the core column lists who activates modules; every account of a client also sees which optional modules are active, read only (changed 2026-10-14, Sprint 3, unit 3). Feature toggles are not in this matrix. The feature registry is empty in v1; each feature names its toggle group when it is added (docs/schema/activation.md).

## Links

- docs/modules/visitors.md
- docs/modules/_template.md
- docs/schema/core.md
- docs/schema/activation.md
- docs/module-map.md
- BACKLOG.md, Open questions 3 and 4 (closed by this document)
