# Schema: Visitors

Status: draft
Last updated: 2026-11-01

Decisions only, no SQL yet (schema-first). Follows the conventions in docs/schema/core.md (client ownership, value lists, timestamps, audit log). Implements docs/modules/visitors.md, Decided, and closes docs/schema/core.md, open question 2.

## Purpose

Records the schema-level decisions for the Visitors module: its tables, their key columns and constraints, and the state model for host approval and multi-day visits.

## Decided

All items approved by the owner on 2026-09-30 (Sprint 2, task 3).

Tables

- Visitors owns ten tables: `visitors`, `visitor_contacts`, `visitor_identity_documents`, `visits`, `visit_participants`, `visit_arrivals`, `visit_types`, `host_refusal_reasons`, `participant_refusals`, `participant_access_tokens`. This replaces the five tables listed earlier in docs/modules/visitors.md, Decided; `visitor_contacts` was added 2026-10-24 (Sprint 3, unit 5). Two settings tables were added 2026-10-03 (Sprint 2, task 7): `visitor_client_settings` and `visitor_site_settings`, twelve tables in all (see below) (changed 2026-10-24, Sprint 3, unit 5). Unit 11 adds `visitor_privacy_notices`, thirteen in all (changed 2026-11-01, Sprint 6, unit 11, docs/app.md J1).
- Visitors is mandatory, so its RLS policies do not call `is_module_active` (docs/schema/activation.md).
- Every table carries `client_id NOT NULL` and `created_at` (docs/schema/core.md). `visit_participants`, `visit_arrivals` and `participant_refusals` also carry `site_id`, with composite foreign keys to their parent (for example `(visit_id, site_id, client_id) -> visits (id, site_id, client_id)`), so RLS filters on `client_id` and `site_id` without joins.

`visitors` (one person, unique per client)

- Columns: `id`, `client_id`, `first_name`, `last_name`, `company_name`, `preferred_language`, `gdpr_consent_version`, `gdpr_consent_at`, `gdpr_accepted_via` (`visitor` or `agent`), `anonymized_at`, `last_activity_at`, `created_at`, `updated_at`. `UNIQUE (id, client_id)`. Email and phone live in `visitor_contacts` (below) (changed 2026-10-24, Sprint 3, unit 5).
- Email rules as in docs/schema/core.md, Visitor identity; they apply to `visitor_contacts` (changed 2026-10-24, Sprint 3, unit 5).
- `preferred_language` is text with no CHECK until the UI languages are decided (BACKLOG.md, open question 8).
- `last_activity_at` (`timestamptz`) replaces `delete_after` (decided 2026-10-01, Sprint 2, task 4). Triggers on the visit tables keep it at the latest of the visitor's last activity and the end of the last day of their visits. The retention job computes the deadline from it and the current retention setting (docs/modules/visitors.md, Retention and anonymization).
- Triggers (decided 2026-10-24, Sprint 4, unit 6): `last_activity_at` never goes down. It becomes the greatest of its value, `now()` and the end of the visit's `expected_end_date` in the site's time zone, on a participant insert or update, a change of the visit's dates, a check-in or a check-out. A participant insert or update moves it only when made by a user (`auth.uid()` set), so the jobs of unit 7 (`no_show`, anonymization of a visit) do not move it and anonymizing a visit does not push back the anonymization of its visitors. The function is `SECURITY DEFINER` in `private`.
- Anonymizing a visitor also deletes their `visitor_hse_records` (HSE), with the same result as a deletion, since anonymization does not cascade (decided 2026-10-02, docs/schema/activation.md, Grace period and purge).
- Constraints (decided 2026-10-24, Sprint 3, unit 5): `first_name` and `last_name` are set while `anonymized_at` is null; an anonymized row has the names and `company_name` null, so a half-done anonymization is rejected. The GDPR consent columns are all set or all null, and `gdpr_consent_version` is text with no foreign key until the notice text storage is decided (changed 2026-11-01, Sprint 6, unit 11, docs/app.md J2: an `integer` with a foreign key to the notice of the client of the visitor). `last_activity_at` is NOT NULL with the insert time as default, so a visitor without visits ages from creation; its triggers come with the visits (unit 6). `updated_at` does not move on an update that changes nothing.
- Access (decided 2026-10-24, Sprint 3, unit 5): `client-admins` read the whole client and delete visitors of their client (contacts and documents follow by cascade); platform admins read through a support session (`has_support_access`), read only. Site accounts get their read policies through the visits in unit 6 and read nothing before. No insert and no update from the API in unit 5: the inserts come with the visit flows of unit 6, the manual anonymization with the function of unit 7 shared with the job.
- Site accounts (decided 2026-10-24, Sprint 4, unit 6): a site account reads a visitor through a participation it can read (`visits`, Read, below). No site account inserts or updates `visitors`, `visitor_contacts` or `visitor_identity_documents` directly: the lookup-or-create, the autofill by exact email, the document match at entry and the search by hash are `SECURITY DEFINER` functions in `private` behind a `SECURITY INVOKER` RPC in `public`, executable only by `authenticated`, called with the user's JWT, and built with the flows, not in unit 6. `visit_participants.visitor_id` is ON DELETE RESTRICT: a `client-admin` deletes only a visitor without participations and anonymizes the others (unit 7).
- Unit 10 (decided 2026-10-31, Sprint 6 step 6a, docs/app.md Y5 to Y7): the lookup-or-create by exact email is a `SECURITY DEFINER` function in `private` that takes a visit and refuses (42501) a caller who cannot add participants to it. Only the `SECURITY INVOKER` RPCs `create_visit` (a visit with all its participants, one transaction) and `add_visit_participant` call it, so no visitor id is returned for an email alone. A match is a visitor of the client, not anonymized, with that `email_normalized`; it keeps its names, takes the company given and gets a missing phone or language. `visitor_autofill(email)` returns the five fields of docs/modules/visitors.md (Visitor data) to client-admins, site-responsibles and hosts, never to `security`; `reception` is decided in step 6c.
- Unit 10 build (decided 2026-11-01, Sprint 6 step 6a, docs/app.md Z1 to Z4): `create_visit` (1 to 20 participants) and `add_visit_participant` serve the editors of an office visit; reception gets them in step 6c and security in step 6d. `private.visitor_for_visit` returns the visitor id only to them, and they insert the participant under RLS. An empty company leaves the company of the visitor. The names of a visitor are not blank (`visitors_names_not_blank`).
- Audit (decided 2026-10-24, Sprint 3, unit 5): the generic trigger, with `client_id`, the three GDPR consent columns, `anonymized_at`, `last_activity_at`, `created_at` and `updated_at` in the allowlist; names, `company_name` and `preferred_language` are masked.

`visitor_contacts` (decided 2026-10-24, Sprint 3, unit 5)

- Columns: `visitor_id` (primary key), `client_id`, `email`, `email_normalized` (generated, `lower(trim(email))`), `phone`, `created_at`, `updated_at`. Composite foreign key `(visitor_id, client_id) -> visitors (id, client_id)` ON DELETE CASCADE. The partial unique index of docs/schema/core.md, Visitor identity, is on this table.
- The row exists only while it holds a contact (email or phone set); anonymizing the visitor deletes it.
- It is its own table because RLS filters rows, not columns: `security` sees no contact data (docs/modules/visitors.md, Groups and permissions), the same reason as `participant_refusals`. Read access as on `visitors`; `security` never gets a read policy on it (the optional phone at the gate is written through the lookup-or-create function, write only) (changed 2026-10-24, Sprint 4, unit 6).
- Audit: the generic trigger with `client_id`, `created_at` and `updated_at` in the allowlist; `email`, `email_normalized` and `phone` are masked.

Company (closes docs/schema/core.md, open question 2)

- The visitor's company is free text. There is no `companies` table in Visitors.
- `visit_participants.company_name` records the company for that visit. `visitors.company_name` keeps the last one used, only for the autofill by exact email. Reports by company read the participant rows.
- If a module later introduces a `companies` table, a nullable `company_id` can be added without rewriting.

`visitor_identity_documents`

- Columns (decided 2026-10-01, Sprint 2, task 4): `id`, `client_id`, `visitor_id` (composite foreign key with `client_id`, ON DELETE CASCADE), `type`, `number_hmac` (`bytea`, empty after the number's retention ends), `hmac_key_version` (`smallint`), `last_entered_at`, `created_at`, `updated_at`. `UNIQUE (client_id, type, number_hmac)`. There is no number column. `last_entered_at` (`timestamptz`, NOT NULL, the insert time as default) is set at each match at entry (unit 6), and the number's retention is counted from it (changed 2026-10-24, Sprint 3, unit 5).
- `number_hmac` is the HMAC-SHA256 of the client id, the type and the normalized number, computed in server code with a key from the server environment (docs/modules/visitors.md, Protection of the number).
- Access (decided 2026-10-24, Sprint 3, unit 5): `client-admins` read the whole client, for the search by hash; platform admins through a support session, read only; no site account ever reads it (write only). No insert from the API in unit 5: the document at check-in comes with unit 6.
- Audit (decided 2026-10-24, Sprint 3, unit 5): the generic trigger with `client_id`, `visitor_id`, `type`, `hmac_key_version`, `last_entered_at`, `created_at` and `updated_at` in the allowlist; `number_hmac` is masked.

`visit_types` (per-client catalog)

- The catalog pattern of docs/schema/core.md, Value lists: `id`, `client_id`, `code`, `label`, `is_active`, `UNIQUE (client_id, code)`.
- Plus `zone` (`office` or `gate`) and the required fields as booleans: `requires_email`, `requires_phone`, `requires_company`, `requires_vehicle_plate`, `requires_identity_document`. Checked on the server. Enforced by the database from unit 10 (decided 2026-10-31, docs/app.md Y8): on the insert of a participant, on an update that would empty a required field, and for the `expected` participants when the visit type changes; `requires_identity_document` at check-in.
- Unit 10 build (decided 2026-11-01, Sprint 6 step 6a, docs/app.md Z5 and Z6): a flag switched on later is not retroactive, and empty means null or only spaces; an inactive visit type is refused for a new visit and on a change of type, and a visit keeps its type once the type is deactivated.
- A new client gets no default types; default types per zone stay open (docs/modules/visitors.md, open question 9), and the dev seed holds dev types (changed 2026-10-24, Sprint 3, unit 5).
- `code` and `zone` cannot change after insert (trigger), so that changing a type's zone cannot turn an office visit into a gate visit (the IDEA-016 policy checks `zone = 'office'` only at insert); `label`, `is_active` and the `requires_*` flags stay editable. An entry is deleted only while unused, through the RESTRICT foreign keys of unit 6 (decided 2026-10-24, Sprint 3, unit 5).
- Read: every account of the client; platform admins through a support session, read only. Write: `client-admins` insert, update and delete the types of their client. Audit: the generic trigger, every column in the allowlist (configuration, no personal data) (decided 2026-10-24, Sprint 3, unit 5).

`visits`

- Columns: `id`, `client_id`, `site_id`, `visit_type_id` (composite foreign key with `client_id`), `host_user_id`, `purpose`, `start_date`, `expected_end_date`, `expected_start_time`, `expected_end_time`, `created_by`, `cancelled_at`, `cancelled_by`, `created_at`, `updated_at`. `UNIQUE (id, site_id, client_id)`.
- User references (decided 2026-10-24, Sprint 4, unit 6): `host_user_id`, `created_by`, `cancelled_by`, `host_decided_by`, `checked_in_by`, `checked_out_by` and `refused_by` are composite foreign keys to `users (id, client_id)` ON DELETE RESTRICT. An account with visit history is disabled, not deleted, as a platform admin with support sessions (docs/schema/core.md, Identity tables); the disable path is BACKLOG.md, open question 10. The foreign keys between the visit tables are RESTRICT too: the API has no delete path on them.
- Dates are `date` in the site's time zone and times are `time` (docs/schema/core.md, Timestamps). `CHECK (expected_end_date >= start_date)`. The two times are both set or both null, and the end is after the start: no window across midnight in v1. A gate walk-in has `start_date` today and no times.
- No status column: a visit is active while at least one participant is checked in (docs/modules/visitors.md, Decided).
- Host on site: a trigger on insert and on update of `host_user_id` checks that the host has `site_members.is_host` on the visit's site. The foreign key is `(host_user_id, client_id) -> users (id, client_id)`. This deviates from docs/schema/core.md, Client ownership, because a foreign key to `site_members` would block removing the host role from someone with past visits.
- Cancellation is allowed only while no participant is checked in. Participants not yet in a final state become `cancelled` and their tokens are revoked.
- Cancelling is final (decided 2026-10-24, Sprint 4, unit 6): the trigger sets `cancelled_at = now()` and `cancelled_by` to the caller, and neither is ever cleared. A cancelled visit takes no edit, no participant and no arrival.
- Creators and edits (decided 2026-10-03, Sprint 2, task 6; BACKLOG.md, IDEA-016): besides `hosts`, `site-responsibles`, `reception` and `security`, `client-admins` insert visits at any site of their client. Their INSERT policy checks `client_id = current_client_id()`, `is_client_admin()`, `created_by = auth.uid()` and, with an `EXISTS` on `visit_types`, that the visit type has `zone = 'office'` and the same client. Their UPDATE policy (edit and cancel) requires `created_by = auth.uid()` and `is_client_admin()`. `visit_participants` follows the parent visit under the same condition. Client-admins get no write policy on `visit_arrivals` or `participant_refusals`. The host trigger above is unchanged and also runs when a client-admin sets or changes the host. The server notifies the host at creation, and the old and the new host on a change of host, by the server action that makes the change, through the SMTP adapter of docs/app.md F2, not through Inngest; no column is added (changed 2026-10-31, Sprint 6 planning, F2).
- Notifications of step 6a (decided 2026-10-31, docs/app.md Y12): the host is also told when someone else cancels the visit, and the visitors with an email get the invitation, an update when the dates or times change, and a message at the cancellation of the visit or of their participation. Changed 2026-11-01 (Sprint 6, commit 3, docs/app.md X9): the host is also told when someone else changes the dates or times, and the expected visitors get the update when the host changes.
- Who creates and edits (decided 2026-10-24, Sprint 4, unit 6): hosts create office visits where they are host, at their site, and edit or cancel only those; `site-responsibles` create, edit and cancel visits of both zones at their site; `reception` creates office and gate visits at its own site and does not edit or cancel; `security` creates gate visits only and does not edit or cancel. A gate visit stays walk-in only, for every group: it is created with `start_date` today (site-local) and no times, which do not change later. The visit type changes only within its zone.
- Participants (decided 2026-10-24, Sprint 4, unit 6): the editors of the visit and, at its site, `reception` (both zones) or `security` (gate visits) add them. An editor sets one `expected` participant to `cancelled`, not while it has an arrival in progress, and its tokens are revoked. No participant is deleted.
- Read (decided 2026-10-24, Sprint 4, unit 6), in RLS: `client-admins` the whole client; `site-responsibles` the visits of their site; hosts their own visits; `reception` the visits of its site whose dates touch today or tomorrow (site-local), gate visits included; `security` today's gate visits of its site and the participants with an arrival today, never contact data; platform admins through a support session, read only. Participants, arrivals and visitors follow, through per-row `SECURITY DEFINER` helpers in `private`. A visit that `reception` registers beyond tomorrow is not readable back by it, so the flows choose its `id`.
- Dates of a visit with arrivals (decided 2026-10-24, Sprint 4, unit 6): a change of `start_date` or `expected_end_date` must keep every arrival of the visit within the new dates. Extending is always allowed; shortening stops at the last arrival. A participant already `checked_out` (final) stays so after an extension.
- Start date (decided 2026-10-31, Sprint 6 step 6a, docs/app.md Y9; unit 10): a visit cannot be created with a `start_date` before the site's today (site-local), and `start_date` cannot change to such a date.

`visit_participants` (one person at one visit)

- Columns: `id`, `client_id`, `site_id`, `visit_id`, `visitor_id` (composite foreign key with `client_id`), `status`, `company_name`, `vehicle_plate`, `badge_code`, `created_at`, `updated_at`. `UNIQUE (visit_id, visitor_id)`.
- `status` in (`expected`, `checked_out`, `refused`, `cancelled`, `no_show`). There is no `checked_in` status here: who is on site is derived from today's arrival.
- `badge_code`: 128 random bits in hex, generated in the database, `UNIQUE` where not null, stored in clear (it only allows a check-out on the site's tablet). Issued at the first office check-in, valid for the whole visit and not reissued per day; a reissue replaces it. Gate visitors get none, and the agent records their check-out. (changed 2026-10-24, Sprint 4, unit 6).

`visit_arrivals` (one participant on one site-local day)

- Columns: `id`, `client_id`, `site_id`, `participant_id`, `arrival_date`, `status`, `blocked_gate`, `host_notified_at`, `wait_expires_at`, `host_decided_at`, `host_decided_by`, `checked_in_at`, `checked_in_by`, `checked_out_at`, `checked_out_by`, `checkout_method`, `created_at`, `updated_at`. `UNIQUE (participant_id, arrival_date)`.
- The row is created when the person actually arrives, not in advance for each day. "Expected today" means: participant `expected`, today between `start_date` and `expected_end_date`, and no arrival today.
- `host_decided_by` records who decided, without assuming it is the visit's host; the database checks that it is (changed 2026-10-24, Sprint 4, unit 6). A backup host (BACKLOG.md, IDEA-019) would need no schema change.
- `checkout_method` in (`tablet`, `email`, `staff`, `auto`) (decided 2026-10-24, Sprint 4, unit 6), from Proposed: `staff` covers `reception`, `security` and `site-responsibles`, `tablet` is the reception tablet, `email` and `auto` come from the jobs. `checked_out_by` records who. The database sets it with the other decision and check-in or check-out columns, which the API cannot write.

`host_refusal_reasons` and `participant_refusals`

- `host_refusal_reasons` follows the catalog pattern (docs/schema/core.md, Value lists). `code` cannot change after insert (trigger). Read: `client-admins`, `site-responsibles` and hosts of the client, not `reception` or `security`; platform admins through a support session, read only. Write: `client-admins` insert, update and delete the reasons of their client. Audit: every column in the allowlist (decided 2026-10-24, Sprint 3, unit 5).
- `participant_refusals (participant_id primary key, client_id, site_id, arrival_id, reason_id, refused_by, refused_at)`, with a composite foreign key on `(reason_id, client_id)`. It is its own table because RLS filters rows, not columns: `reception` and `security` have no policy on it and see only `visit_participants.status = 'refused'` (docs/modules/visitors.md, Host approval).
- Refusal (decided 2026-10-24, Sprint 4, unit 6): the host refuses by inserting the row, with the arrival and an active reason; the trigger sets `refused_by` and `refused_at`, moves the arrival and the participant to `refused` and revokes the participant's tokens. A refusal is accepted while the arrival is `awaiting_host`, also after `wait_expires_at`; an approval only before it. Read: the host who refused, `site-responsibles` of the site, `client-admins`, platform admins through a support session.

`participant_access_tokens`

- Columns: `id`, `client_id`, `participant_id`, `purpose` (`pre_registration` or `checkout`), `token_hash` (sha256, `bytea` of 32 bytes, `UNIQUE`), `expires_at`, `used_at`, `revoked_at`, `created_at`. The raw token is never stored. (changed 2026-10-24, Sprint 4, unit 6).
- A token expires at the end of `expected_end_date` in the site's time zone; the database sets `expires_at` at insert and after a change of the visit's dates. It is revoked when the participant is cancelled, including by the cancellation of the visit, or refused (changed 2026-10-24, Sprint 4, unit 6).
- RLS on, with no policy and no grant for the API roles: only server code reads and consumes tokens (decided 2026-10-24, Sprint 4, unit 6), from Proposed. The path for email links without an account is open (Next.js scaffold, class 2 list).
- `pre_registration` serves BACKLOG.md, IDEA-013 (approved 2026-09-30); `checkout` serves check-out by email (docs/modules/visitors.md, Decided).
- Audit of the five visit tables (decided 2026-10-24, Sprint 4, unit 6): the generic trigger; `visits.purpose`, the participant `company_name`, `vehicle_plate` and `badge_code`, and `token_hash` are masked. Approval and refusal reach the audit log through the generic trigger, with the host as actor (docs/schema/core.md, Audit log).

`visitor_privacy_notices` (decided 2026-11-01, Sprint 6, unit 11, docs/app.md J1 to J3)

- Columns: `id`, `client_id`, `version` (`integer`, from 1 per client), `body` (the text, 1 to 20000 characters, not blank), `created_by` (a composite foreign key to `users (id, client_id)`), `created_at`; `UNIQUE (client_id, version)`. A trigger numbers the version under an advisory lock per client and refuses a text equal to the current version (23514). The current version is the highest.
- Access: every account of the client reads it; platform admins through a support session, read only; client-admins insert `client_id`, `body` and `created_by` (their own id). No update and no delete, for anyone: a version a visitor accepted never changes (J3).
- Audit: the generic trigger, with `client_id`, `version`, `created_by` and `created_at` in the allowlist; `body` is masked, since the table keeps it.

`visitor_client_settings` and `visitor_site_settings` (decided 2026-10-03, Sprint 2, task 7)

- Follow docs/schema/core.md, Module settings. Columns, with the client default: `auto_checkout_time` (`time`, 22:00), `working_hours_start` and `working_hours_end` (`time`, 08:00 and 18:00, end after start), `host_wait_minutes` (`smallint`, 25, `BETWEEN 5 AND 120`), `number_retention_months` (`smallint`, 12, greater than 0) and `retention_months` (R, `smallint`, 12, greater than 0). The upper limits of the two retentions are left to the legal review (docs/modules/visitors.md, open question 4).
- The two retentions can only be shortened on a site (site value lower than or equal to the client's current value, checked by a trigger on insert and on an update that changes that retention, docs/schema/core.md, Module settings; effective value `LEAST`). The automatic check-out time, the working hours and the waiting period are overridden freely within the CHECKs. On a site row the working hours are set as a pair: both null or both set (changed 2026-10-20, Sprint 3, unit 4).
- `visitor_site_effective_settings(site_id)` returns the effective values of a site: one row with `site_id`, `client_id` and the six settings, the site value or else the client value for the automatic check-out time, the working hours and the waiting period, and `LEAST` of the two for the retentions. It is an RPC in `public`, STABLE and `SECURITY INVOKER`, executable only by `authenticated`; for a site whose settings the caller cannot read it returns no row (docs/schema/core.md, Module settings). The retention job, the automatic check-out job and the database's computation of `wait_expires_at` use it (changed 2026-10-20, Sprint 3, unit 4; changed 2026-10-24, Sprint 4, unit 6).
- `office_walk_ins_allowed` (decided 2026-10-31, Sprint 6 planning, docs/app.md F4): `boolean`, true by default on the client row, with a nullable override on the site row, overridden freely; `visitor_site_effective_settings` returns the site value or else the client value. Built in step 6c with its own unit: the database rejects an office visit that `reception` creates with `start_date` today (site-local) where the effective value is false.

State model

- Arrival status (`visit_arrivals.status`): `started`, `awaiting_host`, `approved`, `checked_in`, `checked_out`, `expired`, `refused`, `blocked`. `blocked_gate` in (`blacklist`, `nda`, `hse`) is set if and only if the status is `blocked`.
- Enforcement (decided 2026-10-24, Sprint 4, unit 6): triggers allow only these transitions and only for the groups that may make them. An arrival is created `started`, only for today's site-local date within the visit, for an `expected` participant of an active visit, by `reception` (both zones), `security` (gate visits) or a `site-responsible` of the site. `started -> awaiting_host`, `started -> blocked` (blacklist or NDA), `approved -> checked_in` and `approved -> blocked` (HSE): the same groups. `awaiting_host -> expired` (after `wait_expires_at`) and `expired -> awaiting_host` (the same day): `reception` or `security`. `awaiting_host -> approved`: the visit's host, before `wait_expires_at`. `awaiting_host -> refused`: only through `participant_refusals`. `checked_in -> checked_out`: the same groups with `staff`, `reception` also with `tablet`, and the jobs (no JWT) with `auto` or `email`. Every other column of the arrival is set by the trigger.
- Order, per docs/modules/visitors.md, Check-in order: `started` (blacklist, GDPR notice and NDA gates; the GDPR notice gate added 2026-10-31, Sprint 6 planning, docs/app.md F5, built in step 6b) -> `awaiting_host` -> `approved` (HSE gate) -> `checked_in` -> `checked_out`. A failed gate ends in `blocked`.
- Unit 11 (decided 2026-11-01, Sprint 6 step 6b, docs/app.md J4 to J7 and J11): the GDPR notice gate is a trigger that fires after the guard on every entry into `awaiting_host` (the first notification and a renewal) and refuses a client without a notice or a visitor without the acceptance of its current version (23514). `accept_privacy_notice` records the acceptance of the version shown for `reception` and the site-responsibles of the site; `notify_host` starts or renews the arrivals of 1 to 20 participants of one visit and sends them to the host, all or nothing. At check-in a visit type with `requires_identity_document` needs a document of the visitor entered on the day of the arrival, whose number hash is still there.
- Waiting period: a client-level setting with an optional per-site override that `site-responsibles` edit for their own site, the same pattern as the automatic check-out time. At each entry into `awaiting_host` (first notification and renewal) the database sets `host_notified_at = now()` and `wait_expires_at = now()` plus the effective `host_wait_minutes`; a later change of the setting does not affect waits already running (changed 2026-10-24, Sprint 4, unit 6).
- The database rejects an approval after `wait_expires_at`, which is the source of truth: past it, an `awaiting_host` arrival accepts no approval, and `reception` or `security` set it to `expired` and may renew it the same day (below). Inngest only notifies `reception` or `security` and writes nothing (changed 2026-10-24, Sprint 4, unit 6).
- `expired` ends only that day's arrival: the participant stays `expected` for the remaining days. The same day, `reception` or `security` can move an `expired` arrival back to `awaiting_host` with a new `wait_expires_at`; they notify again and never decide. History stays in the audit log.
- A refusal sets the arrival to `refused`, the participant to `refused` for the whole visit (all days) and writes `participant_refusals`.
- Check-out before `expected_end_date` (site-local date): the arrival becomes `checked_out` and the participant stays `expected`. On or after it, the participant becomes `checked_out`, which is final.
- Daily job at the site's automatic check-out time: `checked_in` arrivals become `checked_out` with `checkout_method = 'auto'`. On the visit's last day, participants become `checked_out`, and those who never arrived become `no_show`.

## Proposed (unconfirmed)

None.

## Open questions

1. Where client settings with per-site overrides are stored (automatic check-out time, working hours, host-approval waiting period, number retention): docs/schema/core.md does not define it yet. To decide before the first migration. Allocated 2026-10-01 to Sprint 2, task 7 (module settings storage), which also covers the retention setting R. -- Closed 2026-10-03: see `visitor_client_settings` and `visitor_site_settings` above, and docs/schema/core.md, Module settings.
2. Protection of the document number, `delete_after`, and phone and vehicle-plate retention: Sprint 2, task 4. -- Closed 2026-10-01: see `visitors` and `visitor_identity_documents` above, and docs/modules/visitors.md, Decided.
3. Where the short-notice acceptance of BACKLOG.md, IDEA-014 is stored: with the NDA/induction text storage, moved out of Sprint 2 on 2026-10-03 and re-planned before the Compliance/HSE migration (SPRINTS.md, Planned sprints).
4. Who may create visits (BACKLOG.md, IDEA-016): Sprint 2, task 6. -- Closed 2026-10-03: see `visits`, Creators and edits, above.
5. Where the client's GDPR notice text and its versions are stored, and how `gdpr_consent_version` refers to them (docs/app.md F5; `visitors`, Constraints): decided in the class 2 list of step 6b. -- Closed 2026-11-01: `visitor_privacy_notices` and the foreign key of `gdpr_consent_version` (docs/app.md J1, J2).

## Links

- docs/modules/visitors.md
- docs/schema/core.md
- docs/schema/activation.md
- BACKLOG.md, IDEA-013, IDEA-014, IDEA-015, IDEA-016, IDEA-019
