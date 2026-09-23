# Access model

Status: draft
Last updated: 2026-09-23

## Purpose

Defines who can do what across ATRIUM: the group model, how users are assigned to clients and sites, and where the boundary sits between the platform core (always-on) and Site Governance (a module). Detailed per-module permissions are defined in each module's own sheet; this document sets the shared model those sheets build on.

## Decided

Only items approved by the owner on 2026-09-20.

Platform core vs. modules

- Core platform (always-on, not part of any module, cannot be disabled per client): `clients`, `sites` (identity: name, address, client), users, site membership, module activation per client, audit log. Every module depends on these; none of them may live inside an optional module, or disabling that module would break every other module's authorization.
- Site-level behavioral settings (automatic check-out time, working hours, document retention, and similar) are owned by the module that uses them, not by the core and not by Site Governance. Each such setting follows the pattern already set in Visitors: a client-level default, with a site-level override that can only shorten it, never lengthen it.
- Site Governance is a module like the others: site policy/profile content broader than one operational module (exact scope to be defined in its own sheet, later in Sprint 1). It does not own the core entities above, and no other module depends on it to function.
- The module named "Security" is renamed to Security Management, to avoid clashing with the `security` group below.
- Every module is optional. Visitors is the only module active by default; all the others are activated per client.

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

- Groups x modules matrix (below): the Visitors, Permanent Contractors, Workforce, HSE, Security Management, Compliance and Emergency Response columns are filled in, from the approved module sheets. The rest is TBD, completed as each module's own sheet is written (Site Governance next), so no permission is guessed ahead of its module's design.
- `site_members` as a single-row-per-person table (`user_id`, `site_id`, `is_responsible`, `is_host`), separate from `reception`/`security`, which are their own account per site rather than rows in this table. To be confirmed at the schema session.

## Open questions

1. Site Governance's exact scope (which site-profile/policy content it owns) is deferred to its own sheet, last in Sprint 1.
2. Audit granularity for `reception`/`security`: actions are attributed to the shared site account, not to a named staff member. If finer tracking is wanted later (for example an optional free-text "operator" field), it is a candidate for BACKLOG, not a blocker here.
3. How `client-admins` is scoped in Supabase auth/RLS relative to `platform_admins` and site-level accounts is left to the schema session.
4. Can Visitors be deactivated for a client, or is it only active by default? Permanent Contractors and the contractor part of HSE work without Visitors, so a client could use only those modules. This also settles how module dependencies are enforced when activating or deactivating modules (see docs/modules/hse.md, Dependencies).
5. How the core audit log treats entries that contain personal data of people whose records are deleted or anonymized (raised by docs/modules/permanent-contractors.md, open question 2).

## Groups x modules (skeleton)

| Group | Visitors | Permanent Contractors | Workforce | HSE | Security Management | Compliance | Emergency Response | Site Governance |
|---|---|---|---|---|---|---|---|---|
| platform_admins | Support (all data, contractual) | Support | Support | Support | Support | Support | Support | Support |
| client-admins | Config + client-wide read | Manage contractors, all sites (incl. delete inactive) | Configure module; manage employees, all sites (incl. CSV import, delete inactive, link to account) | Configure inductions/certifications; manage certification catalog, HSE address list, warning period; enter/edit contractor certifications, all sites | Manage blacklist | Configure NDA text/version | Configure module settings; read and export musters (open and closed), all sites | TBD |
| site-responsibles | Manage (own site) | Manage contractors, own site (no delete) | Manage employees, own site (no import, no delete) | See status, no edit (visitors); enter/edit contractor certifications, own site | Notified only, no edit | See status, no edit | Declare and close a muster, conduct roll-call, own site; read musters of own site, no export | TBD |
| hosts | Own visits | - | - | - | - | - | - | - |
| reception | Manage (office zone) | - | - | Present induction gate | - | Present NDA gate | Declare and close a muster, conduct roll-call, own site; see live on-site list during an open muster | - |
| security | Manage (gate) | - | - | Present induction gate | - | Present NDA gate | Declare and close a muster, conduct roll-call, own site; see live on-site list during an open muster, no contact data (same as Visitors) | - |

## Links

- docs/modules/visitors.md
- docs/modules/_template.md
- BACKLOG.md, Open questions 3 and 4 (closed by this document)
