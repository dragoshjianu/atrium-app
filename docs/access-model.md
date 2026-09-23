# Access model

Status: draft
Last updated: 2026-09-23

## Purpose

Defines who can do what across ATRIUM: the group model, how users are assigned to clients and sites, and where the boundary sits between the platform core (always-on) and the optional modules. Detailed per-module permissions are defined in each module's own sheet; this document sets the shared model those sheets build on.

## Decided

Only items approved by the owner. Unless an item carries its own date, the approval date is 2026-09-20.

Platform core vs. modules

- Core platform (always-on, not part of any module, cannot be disabled per client): `clients`, `sites` (identity: name, address, time zone, client), users, site membership, module activation per client, audit log. Every module depends on these; none of them may live inside an optional module, or disabling that module would break every other module's authorization.
- Site-level behavioral settings (automatic check-out time, working hours, document retention, and similar) are owned by the module that uses them, not by the core. Each such setting follows the pattern already set in Visitors: a client-level default, with a site-level override that can only shorten it, never lengthen it.
- The site time zone is part of the site identity in the core (decided 2026-09-23): a required IANA time zone name per site (for example Europe/Brussels). Site-local times (automatic check-out, working hours, muster timestamps) are interpreted in it. How timestamps are stored is left to the schema session.
- Site Governance is not a module (decided 2026-09-23). No content was found that is broader than one operational module and is neither core nor already owned by the module that uses it. The modules are therefore Visitors, Permanent Contractors, Workforce, HSE, Security Management, Compliance and Emergency Response. Content shared across modules becomes core only through an explicit decision; a new need is logged in BACKLOG.md as an idea (status proposed), see IDEA-010 for the site structure (zones, assembly points).
- The module named "Security" is renamed to Security Management, to avoid clashing with the `security` group below.
- Visitors is mandatory: it is always active for every client and cannot be deactivated (decided 2026-09-23). Every other module is optional and activated per client.

Groups

- `platform_admins`: the developer/operator, global, outside any client. Access to all data, strictly for support; limits are contractual.
- `client-admins`: one per client, not per site. Administers global settings for all of the client's sites.
- `site-responsibles`: individual account, assigned to exactly one site.
- `hosts`: individual account, assigned to exactly one site. A person can be both a site-responsible and a host on their one site.
- `reception`: a shared, functional account (dedicated email/login), exactly one per site. Not tied to a named individual; whoever is on duty uses it.
- `security`: a shared, functional account (dedicated email/login), exactly one per site. Same pattern as reception.

Assignment rules

- A client can have several sites; a site belongs to exactly one client.
- A site can have several site-responsibles, each assigned to exactly one site.
- A site can have several hosts, each assigned to exactly one site. A site-responsible can also be a host, on their own site.
- A site has exactly one `reception` account and exactly one `security` account.
- Every individual account (site-responsibles, hosts) is tied to exactly one site. No cross-subgroup, no multi-site exceptions.

## Proposed (unconfirmed)

- Groups x modules matrix (below): all seven module columns are filled in, from the module sheets, so it is complete. It stays Proposed until the owner approves it.
- `site_members` as a single-row-per-person table (`user_id`, `site_id`, `is_responsible`, `is_host`), separate from `reception`/`security`, which are their own account per site rather than rows in this table. To be confirmed at the schema session.

## Open questions

1. Site Governance's exact scope (which site-profile/policy content it owns) was deferred to its own sheet. -- Closed 2026-09-23: Site Governance is not a module, see Decided.
2. Audit granularity for `reception`/`security`: actions are attributed to the shared site account, not to a named staff member. If finer tracking is wanted later (for example an optional free-text "operator" field), it is a candidate for BACKLOG, not a blocker here.
3. How `client-admins` is scoped in Supabase auth/RLS relative to `platform_admins` and site-level accounts is left to the schema session.
4. Can Visitors be deactivated for a client, or is it only active by default? Permanent Contractors and the contractor part of HSE work without Visitors, so a client could use only those modules. This also settles how module dependencies are enforced when activating or deactivating modules (see docs/modules/hse.md, Dependencies). -- Closed 2026-09-23: Visitors is always active and cannot be deactivated, see Decided; deactivation is logged as IDEA-011. Every dependency on Visitors is therefore always satisfied.
5. How the core audit log treats entries that contain personal data of people whose records are deleted or anonymized (raised by docs/modules/permanent-contractors.md, open question 2).
6. Which group activates and deactivates the optional modules for a client? Module activation is part of the core, but the groups x modules matrix has no row for it. Raised 2026-09-23.
7. What happens to a module's data when the module is deactivated for a client (kept, hidden or deleted), and what does reactivation restore? Raised 2026-09-23.

## Groups x modules (skeleton)

| Group | Visitors | Permanent Contractors | Workforce | HSE | Security Management | Compliance | Emergency Response |
|---|---|---|---|---|---|---|---|
| platform_admins | Support (all data, contractual) | Support | Support | Support | Support | Support | Support |
| client-admins | Config + client-wide read | Manage contractors, all sites (incl. delete inactive) | Configure module; manage employees, all sites (incl. CSV import, delete inactive, link to account) | Configure inductions/certifications; manage certification catalog, HSE address list, warning period; enter/edit contractor certifications, all sites | Manage blacklist | Configure NDA text/version | Configure module settings; read and export musters (open and closed), all sites |
| site-responsibles | Manage (own site) | Manage contractors, own site (no delete) | Manage employees, own site (no import, no delete) | See status, no edit (visitors); enter/edit contractor certifications, own site | Notified only, no edit | See status, no edit | Declare and close a muster, conduct roll-call, own site; read musters of own site, no export |
| hosts | Own visits | - | - | - | - | - | - |
| reception | Manage (office zone) | - | - | Present induction gate | - | Present NDA gate | Declare and close a muster, conduct roll-call, own site; see live on-site list during an open muster |
| security | Manage (gate) | - | - | Present induction gate | - | Present NDA gate | Declare and close a muster, conduct roll-call, own site; see live on-site list during an open muster, no contact data (same as Visitors) |

## Links

- docs/modules/visitors.md
- docs/modules/_template.md
- BACKLOG.md, Open questions 3 and 4 (closed by this document)
