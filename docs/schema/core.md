# Schema: platform core

Status: draft
Last updated: 2026-10-02

Decisions only, no SQL yet (schema-first). Covers the core tables listed in docs/access-model.md, Decided, "Platform core vs. modules". Module tables are decided in their own sheets (docs/modules/) and follow the conventions set here.

## Purpose

Records the schema-level decisions for the platform core: `clients`, `sites`, users, site membership, module activation, audit log, and the conventions every module schema follows.

## Decided

All items approved by the owner on 2026-09-29 (Sprint 2, task 1).

Naming (working hypothesis 1)

- The schema uses the project terminology: client, site, assignment; never "tenant" or "org". Tables `clients` and `sites`; foreign-key columns `client_id` and `site_id`; RLS helper functions such as `current_client_id()` and `current_site_id()`; link tables prefixed `site_` or `client_`.
- "Site" always means one workplace of a client. Any subdivision of a site (IDEA-010) gets its own name, such as `zones` or `assembly_points`, never "sub-site", so that `site_id` stays unambiguous.

Platform admins (working hypothesis 4)

- `platform_admins` is its own table (`user_id` primary key, referencing `auth.users`), separate from the client user table `users`, where `client_id` is NOT NULL.
- An `auth.users` account is either a platform admin or a client user, never both, enforced by a trigger on insert into either table. Testing uses separate accounts.
- `is_platform_admin()` (STABLE, SECURITY DEFINER) reads the table and is the only check of platform-admin status. No JWT claim in v1; a claim may come later as a cache, and the table stays the source of truth.
- Rows in `platform_admins` are added only by migration or direct SQL, never through the application. There is no management screen for them.

Accounts and site membership (working hypothesis 2; replaces the `site_members` proposal)

- `users.account_type` is `individual` or `shared`, with `UNIQUE (id, client_id, account_type)`.
- `site_members (user_id primary key, site_id, client_id, account_type, is_responsible, is_host, is_hse)`: one row per individual account, so the primary key alone enforces "one account, one site". `account_type` is fixed to `individual` by a CHECK.
- The three individual roles can be combined on the same site, in any combination. "No cross-subgroup" in docs/access-model.md rules out roles on different sites, not combining roles on one site.
- `site_shared_accounts (site_id, kind, user_id UNIQUE, client_id, account_type)`, with `kind` in (`reception`, `security`) and primary key `(site_id, kind)`: at most one reception and one security account per site in the database. "At least one" is enforced by the application when a site is created. `account_type` is fixed to `shared` by a CHECK.
- Both tables reference `users` through the composite foreign key `(user_id, client_id, account_type) -> users (id, client_id, account_type)`: a shared account can never become an individual member or the reverse, and every account belongs to the client of its site. No trigger is needed.
- `client-admins` is a flag, `users.is_client_admin`: at least one per client, enforced by the application (replaces "one per client"). A client-admin can also be an individual member of one site.
- The multi-site host exception of the original working hypothesis 2 is dropped: every individual account is tied to exactly one site (docs/access-model.md, Decided).

Client ownership (working hypothesis 3)

- `sites` has `UNIQUE (id, client_id)`. Every table holding site data carries `client_id NOT NULL` and the composite foreign key `(site_id, client_id) -> sites (id, client_id)`, so a row can never belong to another client than its site. RLS on client data filters on `client_id` directly, without joins.
- Ownership columns are immutable: `sites.client_id`, and `client_id` and `site_id` on child rows, cannot be updated (a trigger blocks it; no ON UPDATE CASCADE). A site never moves to another client.
- References between two rows of the same client are composite as well, for example `(host_user_id, client_id) -> users (id, client_id)`. Where the rule is "same site", the foreign key targets `site_members (user_id, site_id)`. Applied table by table in the module schemas. Exception: the host of a visit is checked by a trigger (docs/schema/visitors.md), because a foreign key to `site_members` would block removing the host role from someone with past visits.
- Platform-wide registries (modules, features) have no `client_id`; per-client activation lives in its own table with `client_id`. Details in docs/schema/activation.md.

Visitor identity (working hypothesis 5, structural part)

- Visitors are unique per client, never across clients: the same person visiting two clients is two unrelated rows, since each client is a separate controller under GDPR.
- Email is optional in the database, with a partial unique index `UNIQUE (client_id, email_normalized) WHERE email IS NOT NULL`, consistent with docs/modules/visitors.md, Decided. Whether email is required is set per visit type and checked on the server, not by NOT NULL.
- `email_normalized` is lowercase and trimmed, with no provider-specific rules (no Gmail dot or plus-alias handling).
- A change of email updates the same row. The audit log records that the email changed, not the old or the new value (changed 2026-10-02, see Audit log, Personal data in the audit log).
- Email is not a security key: the blacklist cannot rely on it alone. Matching visitors without email, and any matching on the identity document, belongs to the sensitive-data decisions (Sprint 2, task 4). Until then a visitor with no email and no document match gets a new row. Document matching was decided 2026-10-01: a keyed hash of the number (docs/modules/visitors.md, Protection of the number).
- The identity-document policy, the rest of working hypothesis 5, was decided 2026-10-01 (docs/modules/visitors.md, Identity documents and Protection of the number; docs/schema/visitors.md, `visitor_identity_documents`).

Value lists (working hypothesis 5, codes instead of free text)

- System states driven by code (`account_type`, `kind`, participant status and similar): `text` with `CHECK (col IN (...))`, not a Postgres ENUM, so a value can also be removed by a migration.
- Per-client catalogs configured by client-admins (host refusal reasons, visit types): a lookup table `(id, client_id, code, label, is_active)` with `UNIQUE (client_id, code)`; referencing rows use a composite foreign key with `client_id` (see Client ownership).
- Platform-wide registries (modules, features): a global table with `code text PRIMARY KEY`, for example `'visitors'`.
- A catalog entry that has been used is never deleted, only deactivated (`is_active = false`). Physical deletion is allowed only for unused entries.
- `label` is a single text for now. Translated labels depend on the interface language (BACKLOG.md, open question 8) and can be added later in a separate table without breaking foreign keys.

Timestamps

- Instants (check-in, host approval, HSE validation, `created_at`) are `timestamptz`, never `timestamp` without time zone. They are converted to site-local time only for calculation and display, with `AT TIME ZONE sites.time_zone`.
- Recurring wall-clock times (automatic check-out time, working hours) are `time` without time zone, interpreted each day in the site's time zone: 20:00 means 20:00 local time, summer and winter.
- Calendar dates (`expected_end_date`, induction validity dates) are `date` and mean the day in the site's time zone. "Today" for a site is `(now() AT TIME ZONE sites.time_zone)::date`.
- Every table has `created_at timestamptz NOT NULL DEFAULT now()`, plus `updated_at` where needed.
- `sites.time_zone` is validated against `pg_timezone_names` by a trigger on insert and update, since a CHECK cannot run a subquery.
- A site's time zone can be corrected. This changes how recurring times are interpreted from then on, not past instants. The change is recorded in the audit log.

Audit log

- One generic, append-only table: `audit_log (id bigint identity, occurred_at timestamptz, client_id, site_id, actor_user_id, actor_kind, action, entity_table, entity_id, changes jsonb)`. Partitioning by month can come later if volume needs it.
- Append-only: no UPDATE or DELETE from the application, not even by `platform_admins` (privileges revoked, plus a blocking trigger). The only exception is the retention job, which deletes entries by age; no entry is ever updated (decided 2026-10-02, see Personal data in the audit log).
- Written by generic triggers on audited tables (data changes) and by explicit inserts from functions for business events (module activation, host approval or refusal). `actor_kind` is `platform_admin`, `client_user` or `system` (background jobs, automatic check-out).
- Two explicit exceptions to the rules above: no foreign keys to the entities it describes or to the acting user (the log outlives them, so `entity_id`, `site_id` and `actor_user_id` are plain values, and a user account can be deleted; `actor_user_id` added 2026-10-02), and `client_id` is nullable in this table only, for platform-level events with no client.
- Read access in v1: `platform_admins` all rows, `client-admins` the rows of their own client, no other group.

Personal data in the audit log (decided 2026-10-02, Sprint 2, task 4; closes open question 1)

- `changes` holds values only for the columns in the audited table's allowlist: states, dates, codes, foreign keys, `anonymized_at` and similar. For any other changed column it holds only the column name. Personal data (names, email, phone, company, vehicle plate, free text, `number_hmac`) is never in an allowlist, so the log never holds personal data as values. A new column stays masked until it is added to the allowlist.
- The allowlist is passed to the generic trigger as arguments (`TG_ARGV`) in the migration that creates the trigger. It is not a configuration table; a change goes through a migration.
- Erasure needs no change to the log: anonymizing or deleting a person leaves entries that hold only the names of changed columns and plain identifiers. The anonymization itself is recorded the same way, with `actor_kind = system`.
- Retention: entries are kept 24 months, a platform constant, not configurable per client in v1, subject to the legal review (docs/modules/visitors.md, open question 4). A daily pg_cron job calls one `SECURITY DEFINER` function that deletes older entries and writes one `system` entry with the number of rows deleted. With monthly partitioning later, the delete becomes dropping a partition.
- Module purge (docs/schema/activation.md, Grace period and purge): while the purge function runs, the generic triggers write no per-row entries; the function writes one `system` entry per table with the number of rows deleted. The suppression is a transaction-local flag that the trigger honors only when `current_user` is the role that owns the purge function, so the application cannot hide changes by setting it. The retention jobs stay audited per entity.

Platform support access

- Platform admins reach client data only through a support access session: `support_access_sessions (id, client_id, platform_admin_id, reason, opened_at, expires_at, closed_at)`, with a required reason and a maximum duration set globally (for example 4 hours). No session without an expiry. Opening and closing are recorded in the audit log.
- RLS policies on client data use `has_support_access(client_id)`, not `is_platform_admin()`.
- Account configuration needs no session: module activation (docs/access-model.md, Decided) and managing `clients` and `sites` as identity.
- `client-admins` see their own client's support sessions, read only.
- Known limit: the Supabase secret key and direct SQL bypass RLS. That path is covered only contractually and procedurally, and is reserved for migrations and incidents.

## Proposed (unconfirmed)

None.

## Open questions

1. Personal data in audit entries (masking in `changes`, retention, conflict with the right to erasure): Sprint 2, task 4, together with docs/access-model.md, open question 5. -- Closed 2026-10-02: see Decided, Personal data in the audit log.
2. The visitor's company as free text or a `companies` table? -- Closed 2026-09-30: free text, no `companies` table (docs/schema/visitors.md).

## Links

- docs/access-model.md
- docs/module-map.md
- docs/modules/visitors.md
- docs/schema/activation.md
- docs/schema/visitors.md
