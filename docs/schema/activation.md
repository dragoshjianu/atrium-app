# Schema: module and feature activation

Status: draft
Last updated: 2026-10-31

Decisions only, no SQL yet (schema-first). Follows the conventions in docs/schema/core.md (client ownership, value lists, timestamps, audit log). Closes docs/access-model.md, open question 7.

## Purpose

Records the schema-level decisions for the module and feature registries, activation per client (and per site for features), and what module deactivation and reactivation do to a client's data.

## Decided

All decided 2026-09-30.

Registries

- `modules (code text PRIMARY KEY, label text NOT NULL, is_mandatory boolean NOT NULL, created_at)`, seeded by migration with seven snake_case codes: `visitors`, `permanent_contractors`, `workforce`, `hse`, `security_management`, `compliance`, `emergency_response`. `is_mandatory` is true only for `visitors`. The labels are the English module names used in these documents; translated labels wait for BACKLOG.md, open question 8 (decided 2026-10-14, Sprint 3, unit 3). No `is_active` on the registry: modules are not retired platform-wide; activation is per client.
- `features (code text PRIMARY KEY, module_code text NULL -> modules, label text NOT NULL, toggle_level text NOT NULL, created_at)`. `module_code` NULL means a core feature, not part of any module. `toggle_level` is `text` with a CHECK in `platform`, `client`, `site`, and fixes both who toggles the feature and at which granularity:
  - `platform`: `platform_admins`, per client; account configuration, no support session needed (docs/schema/core.md).
  - `client`: `client-admins`, per client.
  - `site`: `site-responsibles`, per site.
- The feature registry is empty in v1. A feature enters it by migration only when its idea is promoted in BACKLOG.md. The first features are decided with the visitor flows (V4 below).

Module activation per client

- `client_modules (client_id, module_code, is_active, activated_at, deactivated_at, purged_at, created_at)`, primary key `(client_id, module_code)`. CHECKs: `is_active = (deactivated_at IS NULL)`; `purged_at IS NULL OR NOT is_active`. On deactivation the row is kept (`is_active = false`, `deactivated_at` set). On reactivation `activated_at` is set again and `deactivated_at` and `purged_at` are cleared. `purged_at` is set by the purge job (see Module deactivation and reactivation). The full history is in `audit_log`.
- Mandatory modules (Visitors) have no row: a trigger rejects a row for a module with `is_mandatory`. `is_module_active(client_id, module_code)`, STABLE, returns true when the module is mandatory or its row exists and is active. No row means inactive.
- Only `platform_admins` write `client_modules` (docs/access-model.md, Decided). In v1 the Data API has no write path to `client_modules` or `feature_activations`: they are written by direct SQL until BACKLOG.md, open question 10 decides the write paths, and their triggers set `activated_at`, `deactivated_at` and `purged_at` to server time and reject any other change. Read access: `platform_admins` every row, without a support session (account configuration); `client-admins` every row of their own client; the other accounts of the client only the active rows, so that the interface knows which modules to show. Every activation, deactivation and purge is recorded by the generic audit trigger (docs/schema/core.md, Audit log) with every column in the allowlist; the registries change only by migration and are not audited (changed 2026-10-14, Sprint 3, unit 3). Changed 2026-10-30 (Sprint 5, session 58): platform admins get a write path through RPCs, V3 below, built in unit 9 `activation_writes` (changed 2026-10-30, Sprint 5, unit 9; Unit 9 build, below).
- No module dependency rules in the v1 schema. The only hard dependency of an optional module is Visitors, which is always active (module sheets, Dependencies). If IDEA-011 is promoted, the block it describes is added then.

Feature activation

- `feature_activations (id, client_id, site_id NULL, feature_code, is_active, activated_at, deactivated_at, created_at)`, primary key `id` (uuid: `site_id` is nullable and the audit log needs a key; changed 2026-10-14, Sprint 3, unit 3), with the same `is_active`/`deactivated_at` CHECK as `client_modules`. Partial unique indexes: `(client_id, feature_code) WHERE site_id IS NULL` and `(site_id, feature_code) WHERE site_id IS NOT NULL`. Composite foreign key `(site_id, client_id) -> sites (id, client_id)`.
- A trigger requires `site_id` NOT NULL exactly when the feature's `toggle_level` is `site`.
- A feature is effectively active when its parent module is active (`is_module_active`; always, for a core feature) and its row exists and is active. No row means off; there is no `default_active`.
- Every toggle is recorded by the generic audit trigger (changed 2026-10-14, Sprint 3, unit 3). Read access: `platform_admins` every row; `client-admins` every row of their own client; the other accounts of the client the active rows at client level and those of their own site (decided 2026-10-14, Sprint 3, unit 3).

Module deactivation and reactivation (closes docs/access-model.md, open question 7)

Applies to the six optional modules; Visitors cannot be deactivated.

- Visibility: site groups (`site-responsibles`, `hosts`, `reception`, `security`, `hse`) lose all access to the module's data. The RLS policies of every module table include `is_module_active(client_id, '<code>')`. `client-admins` keep only data management (see Data). Platform support goes through `has_support_access` as usual. `audit_log` is core, not module data: its entries stay visible under docs/schema/core.md.
- Running processes: the module's check-in gates stop at once (the module sheets already say that without the module active its gate is not enforced); the module's jobs and notifications stop, for example certification expiry alerts; scheduled visits continue in Visitors. Exception: the module's retention and deletion jobs keep running.
- Data: kept and hidden during a grace period of 30 days (see Grace period and purge) counted from `client_modules.deactivated_at`. During the grace period `client-admins` have data management only: read, export and delete, strictly within the rights they already have in the module sheet, no create or edit. At the end of the grace period a platform job (`actor_kind = system`, audited) deletes all of the client's data in that module, including the module's settings and catalogs, and sets `purged_at`. `client-admins` are notified at deactivation and before the purge, so they can export. Not yet: the notifications come with the purge job, before the first optional module that holds data (changed 2026-10-30, Sprint 5, unit 9, W5).
- Existing retention on hidden data continues unchanged: what expires during the grace period is deleted or anonymized under the module's own rules. Data already written elsewhere as an independent snapshot (muster records) follows the rules of the module that owns it, not those of the source.
- Reactivation within the grace period restores what still exists (data, settings, catalogs), not what retention deleted in the meantime. Gates apply from reactivation onwards, with no retroactive re-evaluation of visits made while the module was inactive. Jobs restart on the current state. After the purge the module starts empty, as on first activation; its client settings row is recreated with the platform defaults (docs/schema/core.md, Module settings, decided 2026-10-03).
- Features: switching a feature off stops only its behavior. Its data stays as long as the parent module's data does and follows the rules above with it. Feature-specific retention is decided when the feature's idea is promoted.

Grace period and purge (decided 2026-10-02, Sprint 2, task 4; closes open questions 1 and 2)

- Length: 30 days, a platform constant, the same for every module and client, not configurable per client, subject to the legal review (docs/modules/visitors.md, open question 4). A client that needs more time has the module reactivated; the grace period is never extended.
- The deadline is computed as `deactivated_at` + 30 days; there is no stored column. The length is `platform_module_grace_days()` and the deadline is read through `module_purge_deadline(client_id, module_code)`, used by the purge job and by the Inngest notifications alike (docs/schema/core.md, Platform constants, decided 2026-10-03). The constant changes only by migration: a decrease applies only to deactivations after the change (the migration checks it), an increase applies to all.
- Early purge: `purge_client_module(client_id, module_code, reason)`, called only by `platform_admins` on the client's written request, with a required reason, audited with `actor_kind = platform_admin`. It runs the same purge logic as the job.
- The purge runs on pg_cron (platform rule in docs/modules/visitors.md, Retention and anonymization): a daily job calls one `SECURITY DEFINER` function that purges every module whose deadline has passed. Audit: one `system` entry per table with the number of rows deleted, no per-row entries (docs/schema/core.md, Personal data in the audit log).
- Notifications run on Inngest. Deactivation emits an event; one function per deactivation sends the notice, waits until 7 days before the deadline, checks that the module is still inactive and not purged, sends the reminder, then waits until one day after the deadline, checks `purged_at` and sends the confirmation. After a reactivation the checks fail and nothing more is sent. An early purge sends only the confirmation, emitted by the server after the call. A failed notification never blocks the purge; the deactivation notice already gives the date. Failed pg_cron runs: BACKLOG.md, IDEA-025.
- Rows that reference another module's rows are of two kinds, classified in each module schema when it is written: dependent records, which describe a subject owned by another module and follow it (`ON DELETE CASCADE`), and independent snapshots (muster records), which follow the rules of the module that owns them (above). Example: `contractor_hse_records` (HSE) are deleted with their contractor, including when Permanent Contractors is purged while HSE stays active; the deactivation notice says so. The subject's module triggers it, not the module that owns the dependent records.
- Anonymization does not cascade, so the function that anonymizes a subject also deletes its dependent records explicitly, with the same result as a deletion. This applies to `contractor_hse_records` whatever docs/modules/permanent-contractors.md, open question 1 decides, and to `visitor_hse_records` when a visitor is anonymized (docs/modules/visitors.md, Retention and anonymization).
- Purging HSE while Permanent Contractors stays active deletes `contractor_hse_records` and `certification_types`; the contractors stay.

Switches and write paths (decided 2026-10-30, Sprint 5, session 58, owner: "aprob V1-V5"; from the owner's request after the test of step 4d: the platform admin switches on and off what a client uses)

- V1: the switches are per business capability, a module or a feature of the registries above, not per database action. Configuration values stay settings and catalogs, as in step 4d (docs/schema/core.md, Module settings; docs/app.md, U1 to U10). The invariants are never switchable: host approval, the audit log and client isolation.
- V2: `/platform/clients/[clientId]` gets "Modules and features": the six optional modules, each with its switch and, on deactivation, a warning of the 30-day grace period and the purge after it (Grace period and purge, above), and the features with `toggle_level = platform`. The features with `toggle_level` `client` or `site` go into the client or site area only when such a feature needs it (docs/app.md, E1 and L2).
- V3: a new migration, unit 9 `activation_writes`: RPCs for platform admins, called with their JWT so that the audit log records the actor, write `client_modules` and `feature_activations`. It closes the activation part of BACKLOG.md, open question 10. Constraint: the purge job (unit 7 `jobs`) exists before the first optional module that holds data; none does yet (SPRINTS.md, Planned sprints).
- V4: the first features are decided in the class 2 list of the visitor flows (Sprint 6). Candidates: scheduled visits, pre-registration by link (BACKLOG.md, IDEA-013), check-out on the tablet and check-out by email. HSE induction is the `hse` module, not a feature. Decided 2026-10-31 (Sprint 6 planning, docs/app.md F3): scheduled visits are the base of Visitors, not a feature; pre-registration by link is a feature with `toggle_level = platform` and `module_code = 'visitors'`, entered into the registry by migration in step 6e; check-out on the tablet and check-out by email are decided with the steps that build them.
- V5: the activation is Sprint 5 task 4, before the visitor flows; while the sending domain is not verified in Resend, it goes before step 5, task 3 (SPRINTS.md).

Unit 9 build (decided 2026-10-30, Sprint 5, session 59, owner: "Aprob toate recomandarile"; built in unit 9 `activation_writes`):

- W1 (V3; docs/schema/core.md, Write paths, E6): `SECURITY INVOKER` RPCs in `public`, executable only by `authenticated`, with column grants and RLS policies for platform admins only: `client_modules` insert (`client_id`, `module_code`) and update (`is_active`), `feature_activations` insert (`client_id`, `feature_code`) and update (`is_active`). No grant on `activated_at`, `deactivated_at`, `purged_at` or `site_id`, and no DELETE: the guards of unit 3 keep setting the timestamps.
- W2: `set_client_module_active(p_client_id, p_module_code, p_is_active)` is idempotent: it updates the row, or inserts it at the first activation; deactivating a module with no row changes nothing, since no row means inactive. It refuses another caller (42501), a null switch (22023), an unknown module or client (23503) and the mandatory Visitors (23514); a race on the first activation gives 23505. No upsert: its DO UPDATE writes the key columns, which have no update grant.
- W3 (V2): `set_client_feature_active(p_client_id, p_feature_code, p_is_active)` works the same way for the features with `toggle_level = platform` only (client-level rows, `site_id` NULL), checked by the function and by the policies; another level gives 42501. The write paths of `client` and `site` features come with the first feature of that level. A feature of an inactive module can be switched on; it takes effect when its module is active (Feature activation, above).
- W4: `client_module_states(p_client_id)`, `SECURITY INVOKER`, gives the seven modules of a client as the caller sees them under RLS, Visitors first, with the purge deadline of a deactivated module from `module_purge_deadline`, which `authenticated` may now execute with `platform_module_grace_days` (both `SECURITY INVOKER`); it returns no row for a client the caller cannot read. The interface takes the deadline from it, never from a constant in the app.
- W5: in unit 9 a deactivation changes only the row: no notification, no purge, no early purge and no reason asked (the audit log keeps who and when). No optional module holds data yet and Inngest is not in the stack; the notifications, the purge job and `purge_client_module` come together, before the first optional module that holds data (V3).
- W6: the generic audit trigger of unit 3 records each change with the platform admin as actor (`actor_kind = platform_admin`); a call that changes nothing writes no entry.
- W7: pgTAP in `0090_activation_writes.test.sql`; the 0010, 0020 and 0030 tests now let `authenticated` execute `module_purge_deadline` and `platform_module_grace_days`. No seed change.

## Proposed (unconfirmed)

Registry candidates, all deferred; none is seeded until its idea is promoted:

| Idea | `module_code` | `toggle_level` | Reason |
|---|---|---|---|
| IDEA-019 Backup host | `visitors` | `site` | Delegates are hosts of the same site; the choice belongs to site operation |
| IDEA-020 Entra ID SSO | NULL (core) | `platform` | Needs tenant and authentication configuration: account configuration |
| IDEA-021 Microsoft Teams | `visitors` | `platform` | Needs admin consent in the client's Microsoft 365 tenant |

## Open questions

1. Length of the grace period between module deactivation and the purge: Sprint 2, task 4, with the legal review. -- Closed 2026-10-02: 30 days, see Decided, Grace period and purge.
2. Data owned by one module that references rows of another, for example `contractor_hse_records` (HSE) when Permanent Contractors is deactivated and purged (docs/modules/permanent-contractors.md, open question 6): Sprint 2, task 4. -- Closed 2026-10-02: dependent records follow their subject, see Decided, Grace period and purge.
3. `audit_log` entries holding personal data from a purged module (docs/access-model.md, open question 5; docs/schema/core.md, open question 1): Sprint 2, task 4. -- Closed 2026-10-02: the audit log holds no personal data as values, see docs/schema/core.md, Personal data in the audit log.
4. Offboarding of a whole client (all modules, Visitors and the core): BACKLOG.md, IDEA-024.

## Links

- docs/schema/core.md
- docs/access-model.md
- docs/modules/visitors.md
- BACKLOG.md, open question 10, IDEA-011, IDEA-012, IDEA-013, IDEA-018, IDEA-019, IDEA-020, IDEA-021, IDEA-024, IDEA-025
- docs/app.md, E1 and L2
- SPRINTS.md, Sprint 5, task 4
