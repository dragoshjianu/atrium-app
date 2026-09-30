# Schema: module and feature activation

Status: draft
Last updated: 2026-09-30

Decisions only, no SQL yet (schema-first). Follows the conventions in docs/schema/core.md (client ownership, value lists, timestamps, audit log). Closes docs/access-model.md, open question 7.

## Purpose

Records the schema-level decisions for the module and feature registries, activation per client (and per site for features), and what module deactivation and reactivation do to a client's data.

## Decided

All decided 2026-09-30.

Registries

- `modules (code text PRIMARY KEY, label text NOT NULL, is_mandatory boolean NOT NULL, created_at)`, seeded by migration with seven snake_case codes: `visitors`, `permanent_contractors`, `workforce`, `hse`, `security_management`, `compliance`, `emergency_response`. `is_mandatory` is true only for `visitors`. No `is_active` on the registry: modules are not retired platform-wide; activation is per client.
- `features (code text PRIMARY KEY, module_code text NULL -> modules, label text NOT NULL, toggle_level text NOT NULL, created_at)`. `module_code` NULL means a core feature, not part of any module. `toggle_level` is `text` with a CHECK in `platform`, `client`, `site`, and fixes both who toggles the feature and at which granularity:
  - `platform`: `platform_admins`, per client; account configuration, no support session needed (docs/schema/core.md).
  - `client`: `client-admins`, per client.
  - `site`: `site-responsibles`, per site.
- The feature registry is empty in v1. A feature enters it by migration only when its idea is promoted in BACKLOG.md.

Module activation per client

- `client_modules (client_id, module_code, is_active, activated_at, deactivated_at, purged_at, created_at)`, primary key `(client_id, module_code)`. CHECKs: `is_active = (deactivated_at IS NULL)`; `purged_at IS NULL OR NOT is_active`. On deactivation the row is kept (`is_active = false`, `deactivated_at` set). On reactivation `activated_at` is set again and `deactivated_at` and `purged_at` are cleared. `purged_at` is set by the purge job (see Module deactivation and reactivation). The full history is in `audit_log`.
- Mandatory modules (Visitors) have no row: a trigger rejects a row for a module with `is_mandatory`. `is_module_active(client_id, module_code)`, STABLE, returns true when the module is mandatory or its row exists and is active. No row means inactive.
- Only `platform_admins` write `client_modules` (docs/access-model.md, Decided); `client-admins` read the rows of their own client. Every activation and deactivation is an explicit insert in `audit_log`.
- No module dependency rules in the v1 schema. The only hard dependency of an optional module is Visitors, which is always active (module sheets, Dependencies). If IDEA-011 is promoted, the block it describes is added then.

Feature activation

- `feature_activations (client_id, site_id NULL, feature_code, is_active, activated_at, deactivated_at, created_at)`, with the same `is_active`/`deactivated_at` CHECK as `client_modules`. Partial unique indexes: `(client_id, feature_code) WHERE site_id IS NULL` and `(site_id, feature_code) WHERE site_id IS NOT NULL`. Composite foreign key `(site_id, client_id) -> sites (id, client_id)`.
- A trigger requires `site_id` NOT NULL exactly when the feature's `toggle_level` is `site`.
- A feature is effectively active when its parent module is active (`is_module_active`; always, for a core feature) and its row exists and is active. No row means off; there is no `default_active`.
- Every toggle is an explicit insert in `audit_log`.

Module deactivation and reactivation (closes docs/access-model.md, open question 7)

Applies to the six optional modules; Visitors cannot be deactivated.

- Visibility: site groups (`site-responsibles`, `hosts`, `reception`, `security`, `hse`) lose all access to the module's data. The RLS policies of every module table include `is_module_active(client_id, '<code>')`. `client-admins` keep only data management (see Data). Platform support goes through `has_support_access` as usual. `audit_log` is core, not module data: its entries stay visible under docs/schema/core.md.
- Running processes: the module's check-in gates stop at once (the module sheets already say that without the module active its gate is not enforced); the module's jobs and notifications stop, for example certification expiry alerts; scheduled visits continue in Visitors. Exception: the module's retention and deletion jobs keep running.
- Data: kept and hidden during a grace period counted from `client_modules.deactivated_at`. During the grace period `client-admins` have data management only: read, export and delete, strictly within the rights they already have in the module sheet, no create or edit. At the end of the grace period a platform job (`actor_kind = system`, audited) deletes all of the client's data in that module, including the module's settings and catalogs, and sets `purged_at`. `client-admins` are notified at deactivation and before the purge, so they can export.
- Existing retention on hidden data continues unchanged: what expires during the grace period is deleted or anonymized under the module's own rules. Data already written elsewhere as an independent snapshot (muster records) follows the rules of the module that owns it, not those of the source.
- Reactivation within the grace period restores what still exists (data, settings, catalogs), not what retention deleted in the meantime. Gates apply from reactivation onwards, with no retroactive re-evaluation of visits made while the module was inactive. Jobs restart on the current state. After the purge the module starts empty, as on first activation.
- Features: switching a feature off stops only its behavior. Its data stays as long as the parent module's data does and follows the rules above with it. Feature-specific retention is decided when the feature's idea is promoted.

## Proposed (unconfirmed)

Registry candidates, all deferred; none is seeded until its idea is promoted:

| Idea | `module_code` | `toggle_level` | Reason |
|---|---|---|---|
| IDEA-019 Backup host | `visitors` | `site` | Delegates are hosts of the same site; the choice belongs to site operation |
| IDEA-020 Entra ID SSO | NULL (core) | `platform` | Needs tenant and authentication configuration: account configuration |
| IDEA-021 Microsoft Teams | `visitors` | `platform` | Needs admin consent in the client's Microsoft 365 tenant |

## Open questions

1. Length of the grace period between module deactivation and the purge: Sprint 2, task 4, with the legal review.
2. Data owned by one module that references rows of another, for example `contractor_hse_records` (HSE) when Permanent Contractors is deactivated and purged (docs/modules/permanent-contractors.md, open question 6): Sprint 2, task 4.
3. `audit_log` entries holding personal data from a purged module (docs/access-model.md, open question 5; docs/schema/core.md, open question 1): Sprint 2, task 4.
4. Offboarding of a whole client (all modules, Visitors and the core): BACKLOG.md, IDEA-024.

## Links

- docs/schema/core.md
- docs/access-model.md
- docs/modules/visitors.md
- BACKLOG.md, IDEA-011, IDEA-012, IDEA-018, IDEA-019, IDEA-020, IDEA-021, IDEA-024
