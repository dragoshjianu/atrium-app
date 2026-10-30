# Schema: platform core

Status: draft
Last updated: 2026-10-30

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
- `site_shared_accounts (site_id, kind, user_id UNIQUE, client_id, account_type)`, with `kind` in (`reception`, `security`) and primary key `(site_id, kind)`: at most one reception and one security account per site in the database. "At least one" is enforced by the application when a site is created (changed 2026-10-27, Sprint 4, task 3: see Write paths). `account_type` is fixed to `shared` by a CHECK.
- Both tables reference `users` through the composite foreign key `(user_id, client_id, account_type) -> users (id, client_id, account_type)`: a shared account can never become an individual member or the reverse, and every account belongs to the client of its site. No trigger is needed.
- `client-admins` is a flag, `users.is_client_admin`: at least one per client, enforced by the application (replaces "one per client"; changed 2026-10-27, Sprint 4, task 3: also a trigger, see Write paths). A client-admin can also be an individual member of one site.
- The multi-site host exception of the original working hypothesis 2 is dropped: every individual account is tied to exactly one site (docs/access-model.md, Decided).

Client-admin scope (decided 2026-10-03, Sprint 2, task 6; closes docs/access-model.md, open question 3)

- `is_client_admin()` (STABLE, SECURITY DEFINER) reads `users.is_client_admin` for the current user, the same pattern as `is_platform_admin()`: the table is the source of truth and there is no JWT claim in v1, so a revoked flag takes effect at once. Policies call it as `(select is_client_admin())`, evaluated once per statement.
- Client-admin policies filter on `client_id = current_client_id()` only, never on `site_id`: the role covers every site of the client. Site-level rights come only from `site_members` and `site_shared_accounts`.
- A client-admin who is also an individual member of one site gets the union of both, since permissive policies combine with OR.
- Platform admins reach client data only through `has_support_access(client_id)` (see Platform support access); they have no `users` row, so `is_client_admin()` is false for them.

Client ownership (working hypothesis 3)

- `sites` has `UNIQUE (id, client_id)`. Every table holding site data carries `client_id NOT NULL` and the composite foreign key `(site_id, client_id) -> sites (id, client_id)`, so a row can never belong to another client than its site. RLS on client data filters on `client_id` directly, without joins.
- Ownership columns are immutable: `sites.client_id`, and `client_id` and `site_id` on child rows, cannot be updated (a trigger blocks it; no ON UPDATE CASCADE). A site never moves to another client.
- References between two rows of the same client are composite as well, for example `(host_user_id, client_id) -> users (id, client_id)`. Where the rule is "same site", the foreign key targets `site_members (user_id, site_id)`. Applied table by table in the module schemas. Exception: the host of a visit is checked by a trigger (docs/schema/visitors.md), because a foreign key to `site_members` would block removing the host role from someone with past visits.
- Platform-wide registries (modules, features) have no `client_id`; per-client activation lives in its own table with `client_id`. Details in docs/schema/activation.md.

Visitor identity (working hypothesis 5, structural part)

- Visitors are unique per client, never across clients: the same person visiting two clients is two unrelated rows, since each client is a separate controller under GDPR.
- Email is optional in the database, with a partial unique index on `visitor_contacts` (docs/schema/visitors.md), `UNIQUE (client_id, email_normalized) WHERE email IS NOT NULL`, consistent with docs/modules/visitors.md, Decided. Whether email is required is set per visit type and checked on the server, not by NOT NULL (changed 2026-10-24, Sprint 3, unit 5).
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

Function placement (decided 2026-10-13, Sprint 3, unit 1; planned as a class 2 item of unit 2)

- Functions that are not part of the API live in the schema `private`, which the Data API does not expose: platform constants, trigger functions and `SECURITY DEFINER` helpers. `public` holds the tables and only the functions chosen as RPC; `EXECUTE` on each of them is revoked from `PUBLIC` and `anon` and granted explicitly to the roles that call it, for example only to `authenticated` on `visitor_site_effective_settings` (changed 2026-10-20, Sprint 3, unit 4).
- `EXECUTE` on each function in `private` is revoked from `PUBLIC`, and the schema grants no `USAGE` by default. A role gets `USAGE` and `EXECUTE` only by an explicit grant, for example `authenticated` on the helpers its RLS policies call (unit 2).
- No `SECURITY DEFINER` function lives in `public`. `0000_invariants` checks this, and that neither `PUBLIC` nor `anon` can execute a function in `private` or in `public` (changed 2026-10-20, Sprint 3, unit 4).

Audit log

- One generic, append-only table: `audit_log (id bigint identity, occurred_at timestamptz, client_id, site_id, actor_user_id, actor_kind, action, entity_table, entity_id, changes jsonb)`. Partitioning by month can come later if volume needs it.
- Append-only: no UPDATE or DELETE from the application, not even by `platform_admins` (privileges revoked, plus a blocking trigger). The only exception is deletion by age: the blocking trigger lets a DELETE through only for entries older than `platform_audit_retention_months()`, so a recent entry cannot be deleted even with direct SQL unless the trigger is disabled; UPDATE and TRUNCATE are always blocked, and every insert gets `occurred_at = now()`, so no entry can be backdated. The retention job (unit 7) is a plain DELETE of expired entries (changed 2026-10-13, Sprint 3, unit 1). No entry is ever updated (decided 2026-10-02, see Personal data in the audit log).
- Written by generic triggers on audited tables (data changes); host approval and refusal are data changes of `visit_arrivals` and `participant_refusals` and reach the log through the generic trigger, with the host as actor (changed 2026-10-24, Sprint 4, unit 6). Module activation, deactivation and feature toggles are recorded by the generic trigger (changed 2026-10-14, Sprint 3, unit 3, docs/schema/activation.md). `actor_kind` is `platform_admin`, `client_user` or `system` (background jobs, automatic check-out).
- Two explicit exceptions to the rules above: no foreign keys to the entities it describes or to the acting user (the log outlives them, so `entity_id`, `site_id` and `actor_user_id` are plain values, and a user account can be deleted; `actor_user_id` added 2026-10-02), and `client_id` is nullable in this table only, for platform-level events with no client.
- Read access in v1: `platform_admins` all rows, `client-admins` the rows of their own client, no other group.

Audit log columns and writing (decided 2026-10-13, Sprint 3, unit 1)

- `entity_id` is `text`: the primary-key value of the audited row or, for a composite key, the values in key order joined with `/` (for example `site_shared_accounts`, `client_modules`). The generic trigger reads the key from the catalog, and key columns are not repeated in `changes`.
- `action` is `insert`, `update` or `delete` for the generic trigger; business events use their own codes, added with the units that write them. A CHECK enforces the format (lowercase letters, digits and `_`), not a closed list.
- `changes` is `{"values": {column: {"old": ..., "new": ...}}, "masked": [column, ...]}`: values for allowlisted columns, names only for the others. An insert records `new` and a delete `old`, leaving out null columns; an update records only the changed columns, and an update that changes nothing writes no entry.
- Attribution: `actor_user_id` is `auth.uid()`, null for background jobs and direct SQL. `actor_kind` is `system` when there is no user or when another trigger makes the change (`pg_trigger_depth() > 1`, for example the settings row created on client insert), `platform_admin` when `is_platform_admin()` is true, and `client_user` otherwise. A row changed by a foreign-key cascade is attributed like the statement that caused it, since PostgreSQL fires its triggers at the depth of that statement (changed 2026-10-24, Sprint 3, unit 5).
- `client_id` and `site_id` come from the row's columns; for a row of `clients` or `sites` they are the row's own id, so that a client-admin sees changes to his client and its sites.
- Grants: `SELECT` to `authenticated` only, filtered by the read policies (unit 2); nothing to `anon` or `service_role`. Entries are inserted only by `SECURITY DEFINER` functions in `private`.

Personal data in the audit log (decided 2026-10-02, Sprint 2, task 4; closes open question 1)

- `changes` holds values only for the columns in the audited table's allowlist: states, dates, codes, foreign keys, `anonymized_at` and similar. For any other changed column it holds only the column name. Personal data (names, email, phone, company, vehicle plate, free text, `number_hmac`) is never in an allowlist, so the log never holds personal data as values. A new column stays masked until it is added to the allowlist.
- The allowlist is passed to the generic trigger as arguments (`TG_ARGV`) in the migration that creates the trigger. It is not a configuration table; a change goes through a migration.
- Erasure needs no change to the log: anonymizing or deleting a person leaves entries that hold only the names of changed columns and plain identifiers. The anonymization itself is recorded the same way, with `actor_kind = system`.
- Retention: entries are kept 24 months, a platform constant (`platform_audit_retention_months()`, see Platform constants), not configurable per client in v1, subject to the legal review (docs/modules/visitors.md, open question 4). A daily pg_cron job calls one `SECURITY DEFINER` function that deletes older entries and writes one `system` entry with the number of rows deleted. With monthly partitioning later, the delete becomes dropping a partition.
- Module purge (docs/schema/activation.md, Grace period and purge): while the purge function runs, the generic triggers write no per-row entries; the function writes one `system` entry per table with the number of rows deleted. The suppression is a transaction-local flag that the trigger honors only when `current_user` is the role that owns the purge function, so the application cannot hide changes by setting it. The retention jobs stay audited per entity.

Module settings (decided 2026-10-03, Sprint 2, task 7; closes docs/schema/visitors.md, open question 1)

- Client settings and their per-site overrides are module data. They live in typed tables owned by the module, never on `clients` or `sites` and never in a generic key-value table: `<module>_client_settings (client_id primary key, ...)` with one NOT NULL column per setting and, only for a module whose settings have site overrides, `<module>_site_settings (site_id primary key, client_id, ...)` with the same columns nullable, where NULL means no override for that setting. A new setting is a new column, added by migration.
- The site table has the composite foreign key `(site_id, client_id) -> sites (id, client_id)` with `ON DELETE CASCADE`: its rows are dependent records of the site. The client table of Visitors, `visitor_client_settings`, has `client_id -> clients (id)` with `ON DELETE CASCADE`, so its row goes with the client (changed 2026-10-20, Sprint 3, unit 4).
- Units are part of the column name and values are integers (`retention_months`, `host_wait_minutes`, `induction_validity_days`), not `interval`, so values compare exactly. Wall-clock times are `time` (see Timestamps).
- The client row always exists. A trigger creates it with the platform defaults, which are the column DEFAULTs: for a mandatory module on insert into `clients`, for an optional module on activation in `client_modules`, with `INSERT ... ON CONFLICT DO NOTHING`, so a reactivation within the grace period keeps the existing row and a reactivation after the purge recreates it. Changing a DEFAULT by migration affects only rows created afterwards; existing clients keep their values.
- A site row exists only while the site has an override; deleting it removes all of the site's overrides.
- Override rules depend on the kind of setting. A retention can only be shortened: the site value is lower than or equal to the client value, and a trigger on the site table rejects a higher value on insert (when the retention is set) and on update only when that retention changes, against the client's current value. Wall-clock times and waiting periods are overridden freely, within the column CHECKs. If a client later lowers a retention below an existing site override, the override stays but has no effect: the effective value is `LEAST(client, site)`, and the interface flags it; it does not block other edits of the site row (changed 2026-10-20, Sprint 3, unit 4).
- Each module reads its effective values through one STABLE function, used by its jobs and by server code alike (for Visitors, `visitor_site_effective_settings(site_id)`). The Visitors function is an RPC in `public` (Function placement), `SECURITY INVOKER`, so the caller's RLS applies and a site whose settings the caller cannot read returns no row; `EXECUTE` is revoked from `PUBLIC`, `anon` and `service_role` and granted only to `authenticated` (changed 2026-10-20, Sprint 3, unit 4).
- A change takes effect from the next use: a retention at the next daily job run, on the current value; a waiting period only for waits started afterwards; the automatic check-out time from its next run.
- Reads: `client-admins` the client row and the site rows of every site of their client; site accounts the client row and the row of their own site; platform admins only through a support session (`has_support_access`), read only; other clients nothing (decided 2026-10-20, Sprint 3, unit 4).
- Writes: `client-admins` update the client row (no insert or delete from the application) and manage the site rows of every site of their client; `site-responsibles` insert, update and delete the site row of their own site.
- Audit: the generic audit trigger runs on every settings table, and all their columns are in the allowlist, since settings hold no personal data: the log keeps the old and the new values. A row created by the trigger is recorded with `actor_kind = system`.
- Deactivation and purge: the settings tables of optional modules follow their module's data (docs/schema/activation.md, Module deactivation and reactivation): their RLS policies include `is_module_active`, they are read only during the grace period and deleted by the purge. Visitors cannot be deactivated: the policies of its settings tables do not call `is_module_active`, and its settings are never purged; they go only with the offboarding of the whole client (BACKLOG.md, IDEA-024) (changed 2026-10-20, Sprint 3, unit 4).

Platform constants (decided 2026-10-03, Sprint 2, task 7)

- Values that hold for the whole platform and that clients neither see nor change as settings are STABLE SQL functions, one per constant, in the schema `private` (changed 2026-10-13, Sprint 3, unit 1): `platform_audit_retention_months()` (24), `platform_module_grace_days()` (30) and `platform_support_session_max_hours()` (4, added 2026-10-14, Sprint 3, unit 2). They change only by migration (`CREATE OR REPLACE`). There is no table and no write path from the application.
- STABLE, not IMMUTABLE, so that no cached plan keeps an old value after a migration. They are never used in index expressions, generated columns or CHECK constraints.
- A platform constant is not a platform default: a default is only the starting value of a client setting, a column DEFAULT (see Module settings).

Platform support access

- Platform admins reach client data only through a support access session: `support_access_sessions (id, client_id, platform_admin_id, reason, opened_at, expires_at, closed_at)`, with a required reason (not blank) and a maximum duration of 4 hours, the platform constant `platform_support_session_max_hours()` (changed 2026-10-14, Sprint 3, unit 2). No session without an expiry. Opening and closing are recorded in the audit log, with the reason masked.
- RLS policies on client data use `has_support_access(client_id)`, not `is_platform_admin()`. It is true only for the current platform admin's own session on that client, open and not expired (decided 2026-10-14, Sprint 3, unit 2).
- Account configuration needs no session: module activation (docs/access-model.md, Decided) and managing `clients` and `sites` as identity.
- `client-admins` see their own client's support sessions, read only. Every platform admin sees all support sessions (decided 2026-10-14, Sprint 3, unit 2).
- A platform admin opens a session for himself through the Data API, with `client_id`, `reason` and optionally `expires_at`. A trigger sets `opened_at = now()`, defaults `expires_at` to the maximum and rejects an expiry that is not after now or beyond the maximum. He closes only his own sessions, once, by setting `closed_at`, which the trigger sets to `now()`. No other column changes: a session is never extended (a new session with a new reason is opened instead) and never deleted from the application (decided 2026-10-14, Sprint 3, unit 2).
- Known limit: the Supabase secret key and direct SQL bypass RLS. That path is covered only contractually and procedurally, and is reserved for migrations and incidents.

Identity tables (decided 2026-10-14, Sprint 3, unit 2)

- Columns: `clients.name`, `sites.name`, `sites.address` (one text) and `users.display_name` are NOT NULL, and a site name is unique per client; none of them is blank (CHECK; changed 2026-10-27, Sprint 4, unit 8, N5). Email lives only in `auth.users`.
- `users.is_client_admin` can be true only for an `individual` account (CHECK): a shared reception or security account is never a client-admin. A `site_members` row has at least one role (CHECK).
- Read access for `authenticated`, through RLS. `clients` and `sites`: platform admins all rows, without a session (account configuration); client-admins their client and all its sites; site accounts their client and their own site. `users`, `site_members` and `site_shared_accounts`: the own row; client-admins the whole client; site accounts the accounts of their own site; platform admins only through `has_support_access`. `platform_admins`: each platform admin his own row. `support_access_sessions`: see Platform support access; `audit_log`: see Audit log.
- Writes: no write path from the Data API to the identity tables in v1, except opening and closing a support session. `authenticated` gets SELECT only, `anon` and `service_role` nothing. Who creates and changes clients, sites and accounts, and how an auth account is created, is open (BACKLOG.md, open question 10). Changed 2026-10-27 (Sprint 4, task 3): decided for the first slice in Write paths, below, and built in unit 8; until that migration the rule above held for all of them, and it still holds for `platform_admins` (changed 2026-10-27, Sprint 4, unit 8); the activation tables have their write path since unit 9 (changed 2026-10-30, Sprint 5, unit 9; docs/schema/activation.md, Unit 9 build).
- Deletion: deleting an `auth.users` account deletes its `users` or `platform_admins` row and its site membership (CASCADE), except for the last client-admin of a client (changed 2026-10-27, Sprint 4, unit 8, N1). A client with sites or accounts, a site with members or shared accounts, a platform admin with support sessions and a client user referenced by visit history (docs/schema/visitors.md, `visits`) cannot be deleted (RESTRICT); such a user account is disabled instead (BACKLOG.md, open question 10) (changed 2026-10-24, Sprint 4, unit 6). Client offboarding is IDEA-024.
- Audit: the generic trigger runs on the seven identity tables. Names, addresses, display names and the support reason are recorded by name only.

Write paths (decided 2026-10-27, Sprint 4, task 3, session 47, owner: "aprob"; BACKLOG.md, open question 10, in part; docs/app.md, E0 to E15; built in unit 8 `identity_writes`)

- Who (E2): platform admins insert and rename clients and insert the client-admin accounts of any client, also to recover a client left without one; this is account configuration and needs no support session. Client-admins insert and edit the sites of their client, insert the accounts of all its sites, edit their display names and site roles, and set the client-admin flag. Site-responsibles do the same for the accounts of their own site, without `is_responsible` or `is_client_admin`. Nobody else writes these tables; `platform_admins` stays direct SQL.
- How (E6): column grants and RLS policies on `clients`, `sites`, `users`, `site_members` and `site_shared_accounts`. An operation that writes several rows (a client with its first client-admin, an account with its site role or its shared-account row) is one `SECURITY INVOKER` RPC in `public`, executable only by `authenticated`: it is atomic, and RLS and the audit trigger see the caller. pgTAP tests as for units 1 to 6. Removing an account from its site goes with the disable path (BACKLOG.md, open question 10).
- Auth accounts (E3): the server creates the `auth.users` row by invitation, with the secret key, after it has checked the caller's rights with the caller's JWT, and writes the rows above with that JWT; if that write fails, it deletes the new auth account. The secret key never writes these tables.
- Client-admins (E7): a client is created with its first client-admin in one RPC, and a trigger rejects an update or delete that would leave a client with no client-admin. Both strengthen "at least one per client, enforced by the application" (Accounts and site membership).
- Shared accounts (E8): the site form asks for the emails of both shared accounts; the site is created, then the two invitations go out. If one fails, the site stays and is shown as incomplete, with a new invitation as its action. This relaxes "at least one ... when a site is created" (Accounts and site membership) to a transient state.
- Email in account lists (E9): email lives only in `auth.users`. A `SECURITY DEFINER` function in `private`, behind a `SECURITY INVOKER` RPC in `public`, returns the email only for the accounts the caller can read in `users`; reads never use the secret key.

Unit 8 build (decided 2026-10-27, Sprint 4, task 3, session 48, owner: "aprob"; built in unit 8 `identity_writes`):

- Built: column grants (insert and update only, no delete) and RLS policies on `clients`, `sites`, `users`, `site_members` and `site_shared_accounts`; the RPCs `create_client`, `create_individual_account`, `create_shared_account` and `account_emails`, `SECURITY INVOKER` in `public` and executable only by `authenticated`; the helpers `private.account_is_client_admin` and `private.account_email`, `SECURITY DEFINER`.
- N1 (E7): every client keeps at least one client-admin, checked at commit by constraint triggers (`DEFERRABLE INITIALLY DEFERRED`) on the insert of a client and on `users` when `is_client_admin` is cleared or the row is deleted, also through the deletion of its auth account. A client is created with its first client-admin, and two client-admins can be swapped in one transaction. The checks of one client serialize on a transaction advisory lock, so two concurrent transactions cannot each remove one of the last two client-admins.
- N2: an account that is not a client-admin belongs to a site, checked at commit: an individual account has its `site_members` row, a shared account its `site_shared_accounts` row. `users` has no `site_id`, so this keeps a site-responsible's new accounts on his own site. A client-admin without a site keeps the flag until he gets a site; removal goes with the disable path.
- N3: a site-responsible writes only accounts that are not client-admins and member rows that are not responsible, and leaves them so, since RLS cannot compare old and new values: he does not edit a client-admin of his site, another responsible or his own membership.
- N4 (E9): `account_emails` also returns `invitation_pending` (`email_confirmed_at` is null), so the interface shows the invitations not yet accepted and offers a new one without the secret key.
- N5: client names, site names and addresses, and display names are not blank (CHECK).
- N6: `supabase/seed.sql` writes the clients, sites and accounts in one transaction, since N1 and N2 are checked at commit.
- N7 (known limit, accepted): a caller with write rights who knows the id of an auth account without a `users` row can attach it to his client; such accounts exist only while an invitation is in flight (platform admins are blocked by the exclusivity trigger). Closing it would need a trigger that reads GoTrue state in `auth.users`.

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
