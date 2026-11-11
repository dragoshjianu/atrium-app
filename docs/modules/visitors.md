# Module: Visitors

Status: draft
Last updated: 2026-11-11

## Purpose

Manages external people who visit a site for a short time for a business reason: who they are, who they visit, when, and whether they are on site now. It runs on its own. Other modules attach gates to check-in and are not required for it to work.

## Decided

Only items approved by the owner on 2026-09-20.

Scope and dependencies

- A visitor is a person from outside the company who is on a site for a short time for a business purpose. `visitors` holds personal data only.
- Visitors runs on its own. Compliance, HSE and Security Management attach gates at check-in (NDA, induction, blacklist). Dependencies go one way, towards Visitors.
- NDA acceptance lives in `visitor_compliance_records` (Compliance); inductions and certifications live in `visitor_hse_records` (HSE). The blacklist is owned by Security Management, in its own table with a FK to the visitor.
- Not stored in `visitors` for now: photo, special evacuation needs, emergency contact, job title.
- platform_admins have access to all data, strictly for support. GDPR and confidentiality are covered in the service contract and its annexes.

Visits

- A visit has one host, one site, one purpose and one time window, with several participants (`visits`).
- Invitations, acceptances, refusal, company, vehicle plate and badge live in `visit_participants` (one row per person per visit). Host approval, check-in and check-out live in `visit_arrivals` (one row per participant per site-local day). Decided 2026-09-30; details in docs/schema/visitors.md.
- The host of a visit must be assigned as host on the visit's site. This closes project open question 5. How the database enforces it is left to the schema session.
- `visit_types` are configured by client-admins, with a zone (office or gate) and required fields. Email is required for specific office visit types (interview candidate, auditor, client, service provider, etc.).
- A visit can span multiple days. `expected_end_date` on the visit is the last day. At check-out, if the site's local date is still before `expected_end_date`, the participant returns to `expected` for their next arrival instead of `checked_out`; on or after `expected_end_date`, check-out is final.
- Host approval and the check-in gates run again at each arrival of a multi-day visit (see Host approval).
- A visit is active while at least one participant is checked in; once none are, it is no longer active (owner decision 2026-09-28).
- `client-admins` pre-register office-zone visits at any site of their client, with the host chosen from that site's hosts (decided 2026-10-03, BACKLOG.md, IDEA-016). The host is notified at creation, including by whom; invitations go out at once. A client-admin edits and cancels only the visits they created, under the same rules as the host; a change of host notifies the old and the new host. Approving or refusing an arrival stays with the host, and check-in and the other on-site operations stay with `reception`, `security` and `site-responsibles`. Gate visits stay walk-in only, for every group (changed 2026-10-24, Sprint 4, unit 6).
- Office walk-ins (decided 2026-10-31, Sprint 6 planning, docs/app.md F4; BACKLOG.md, IDEA-036): a client may refuse office walk-ins at all its sites or at some of them, with the setting `office_walk_ins_allowed` (a client value with a site override). A walk-in is an office visit that `reception` creates with `start_date` today (site-local); scheduled visits stay possible for every creator. Gate visits are not affected.
- Required fields (decided 2026-10-31, Sprint 6 step 6a, docs/app.md Y8; moved from Proposed): the `requires_*` flags of a visit type are enforced by the database, not only by the form; the identity document is checked at check-in. A flag switched on later is not retroactive, and an inactive visit type is refused for a new visit (added 2026-11-01, Sprint 6, unit 10, docs/app.md Z5 and Z6).

Visitor data

- Visitors are unique per client. Email is optional in the database and unique per client when filled.
- `visitors` also holds preferred language, GDPR consent (version, date, `accepted_via`), `anonymized_at` and `last_activity_at` (decided 2026-10-01, replaces `delete_after`; see Retention and anonymization).
- The visitor accepts the NDA and the GDPR notice before the visit or at walk-in. The GDPR notice is recorded as consent in `visitors`. In step 6b `reception` records it after the visitor reads the current version on its screen, and a new version is accepted again at the next arrival (added 2026-11-01, Sprint 6, unit 11, docs/app.md J3, J6). The NDA acceptance is recorded in `visitor_compliance_records`.
- A visitor who has been to site A has their data reused at site B: the host enters the email, and a server-side lookup on the exact email fills in only name, company, phone and language. On a match the stored names stay, the company becomes the one given (an empty one leaves it; changed 2026-11-01, Sprint 6, unit 10, Z3) and a missing phone or language is filled, never overwritten (changed 2026-10-31, Sprint 6 step 6a, docs/app.md Y6).
- Visitor data is visible through visits at the user's own site only. Only client-admins see the whole client.
- Read scope of the site accounts (decided 2026-10-24, Sprint 4, unit 6): `site-responsibles` the visits of their site; hosts their own visits; `reception` the visits of its site whose dates touch today or tomorrow (site-local), gate visits included; `security` today's gate visits and anyone with an arrival today, never contact data. Visitors are read through these visits (docs/schema/visitors.md, `visits`).

Identity documents

- `visitor_identity_documents` is linked to the visitor. Fields: type (`id_card`, `drivers_license`, `passport`) and number (series and number, spaces removed and upper-cased on the server). Only a keyed hash of the number is stored, never the number itself (decided 2026-10-01, see Protection of the number). No country, expiry or verification data.
- Unique on (client, type, number hash).
- The number is typed manually: by the visitor on the tablet at reception, by the security agent at the gate (write only).
- The number is never displayed in any interface and nobody reads it. Matching is done on the server at entry (an existing visitor is reused, nothing is shown). Client-admins can search by number and receive the visitor and their visits, not the stored number. Nobody can read the number, platform_admins included: only its keyed hash is stored (decided 2026-10-01).
- The number is kept 1 year by default, configurable per client. A site can only shorten it. After deletion the row keeps the type and the hash becomes empty. The person and the visits remain. The retention is counted from the last time the number was entered (`last_entered_at`), not from the first visit (moved from Proposed 2026-10-24, Sprint 3, unit 5).

Protection of the number (decided 2026-10-01, closes open question 5)

- Only an HMAC-SHA256 of the number is stored, keyed with a secret held in the server environment (one key per environment), never in the database. The hashed message is the client id, the document type and the normalized number, so the same document gives unrelated hashes at different clients.
- The hash is computed in server code before the database is called, so the number never reaches the database or its statement logs. The CNP check runs there too, before hashing.
- Uniqueness, matching at entry and the client-admins search all work on the hash. The number cannot be recovered: a dispute is settled by hashing the document the person presents and comparing.
- The key is versioned. Matching tries every key version still present and rewrites a matched row with the current key. Old hashes disappear with the number's retention, so a rotation completes within the longest number retention in use, with no reprocessing.
- Condition: the legal review (open question 4) must confirm that evidence in disputes means verifying a presented document, not producing the number. If it requires producing the number, application-level encryption is added next to the hash before the first client.

Retention and anonymization (decided 2026-10-01, closes open questions 6 and 7)

- Visitor and visit data follow one retention setting, R: client level, 12 months by default, with a per-site override that can only shorten it. Its limits are left to the legal review (open question 4). The document number keeps its own retention (above).
- `visitors.last_activity_at` is updated by a trigger on any activity of the visitor: a visit they take part in is created or changed, a check-in, a check-out. A visit scheduled in the future pushes it to the last day of that visit. It never goes down, and the jobs (`no_show`, anonymization of a visit) do not move it (changed 2026-10-24, Sprint 4, unit 6); docs/schema/visitors.md, `visitors`.
- A visitor is anonymized when `last_activity_at` + R (client value) has passed. A visit is anonymized when its last day + the site's effective R has passed. Because a site can only shorten R, visits never outlive their visitor.
- Anonymizing a visitor clears name and company, deletes their contacts row (email and phone, `visitor_contacts`), their identity documents and their `visitor_hse_records` (HSE; added 2026-10-02, docs/schema/activation.md, Grace period and purge) and sets `anonymized_at`. Anonymizing a visit clears the vehicle plate and the company on its participant rows. Visit rows stay, without personal data, for statistics (changed 2026-10-24, Sprint 3, unit 5).
- Phone follows the visitor (it lives in `visitor_contacts`, one row per visitor); the vehicle plate follows the visit (it lives in `visit_participants`). Neither has a separate setting (changed 2026-10-24, Sprint 3, unit 5).
- The automatic job anonymizes; deleting a visitor stays a manual action of client-admins, only for a visitor without participations; a visitor with participations is anonymized instead (unit 7) (changed 2026-10-24, Sprint 4, unit 6).
- The job runs daily on pg_cron and calls one `SECURITY DEFINER` function; its audit entries carry `actor_kind = system`. Platform rule: a job that only changes data in the database runs on pg_cron; a job with external effects (email, notifications) runs on Inngest.

Gate and reception

- Security is an access point for vehicles, usually the courtyard entrance: couriers, hauliers and contractors entering by car. It does walk-in only, with check-in and check-out done by the agent. These visitors have no QR and do not accept by email.
- Gate visits have a mandatory host (for example whoever receives the parcel at the warehouse).
- The agent enters name, company, vehicle plate, host, optional phone and the driver's document number. The driver reads the GDPR notice on the post screen and ticks it. `accepted_via` records visitor or agent.
- Reception handles office-zone visits. In office buildings security may be merged with reception. Reception can also register gate-type visits, but only at its own site.

Check-in order

- Gates run in this order at check-in: blacklist check (Security Management, if active), then the GDPR notice (Visitors, always active: the current version of the client's notice, accepted in one step with the NDA; changed 2026-10-31, Sprint 6 planning, docs/app.md F5), then NDA acceptance (Compliance, if active), then Host approval (Visitors, always active - see below), then HSE induction/certification validity check (HSE, if active), then check-in. Each optional module's gate runs only if that module is active (decided 2026-09-28). The database refuses an arrival sent to the host without the acceptance of the current notice (added 2026-11-01, Sprint 6, unit 11, docs/app.md J5).

Host approval

- No visitor enters without the approval of the visit's host, even when the visitor is not on the blacklist and even when the host created the visit. The rule applies at both entry points (`reception` and the `security` gate) and to every participant, on every arrival; in a multi-day visit the host approves each day (see Visits).
- Only the host approves or refuses, from their own account. The notification email links to the application, where the host has Approve and Deny buttons; hosts also have a web area for pending approvals.
- `reception` and `security` cannot decide for the host. When a visitor arrives, they notify the host and wait; if the host has not answered by the end of the waiting period, they tell the visitor to come back another day or to contact the host beforehand.
- The waiting period (for example 25 minutes from the host notification) is a client-level setting, with an optional per-site override that `site-responsibles` edit for their own site (decided 2026-09-30).
- A refusal requires a reason, chosen from a per-client catalog (no free text). It applies to the whole visit for the refused participant, covering all days; the host may refuse one, several or all participants. A refusal has no effect on the visitor's other visits and does not add them to the blacklist; a blacklist entry is a separate, explicit action (Security Management).
- The refusal reason is visible to the host who gave it, `site-responsibles` of the site, `client-admins` of the client, and `platform_admins` for support. `reception` and `security` see only that the participant was refused, not the reason. The visitor is never shown the reason.

Check-out and reminders

- At reception, check-out is done on the self check-in tablet (the visitor scans the QR on the sticky badge, valid for the whole visit, and is marked departed), or later by email, or automatically at a set time (for example 22:00). Reception must tell the visitor verbally to check out when leaving.
- The automatic check-out time is set per site, with a client-level default. At that time everyone appears departed. `checkout_method` is informational (statistics) and does not change the status.
- Reminder emails: one 15 minutes before the end of the visit or working hours, and a second one 30 minutes after it.

Known limits and later add-ons (paid, pricing undefined)

- Muster: at the automatic check-out time everyone appears departed, including multi-day or night visitors. An exception for participants whose visit window ends after the cut-off is a later paid add-on for the client. For muster purposes specifically, this is narrowed without changing Visitors' own status: see docs/modules/emergency-response.md.
- ID card reader add-on. Until then the number is typed manually.

Tables

- Visitors owns ten tables (decided 2026-09-30, replaces five; `visitor_contacts` added 2026-10-24, Sprint 3, unit 5): `visitors`, `visitor_contacts`, `visitor_identity_documents`, `visits`, `visit_participants`, `visit_arrivals`, `visit_types`, `host_refusal_reasons`, `participant_refusals`, `participant_access_tokens`. Columns, constraints and the state model: docs/schema/visitors.md. Two settings tables were added 2026-10-03: `visitor_client_settings` and `visitor_site_settings` (docs/schema/visitors.md). `visitor_privacy_notices`, the privacy notice of the client by version, was added 2026-11-01 (Sprint 6, unit 11, docs/app.md J1).
- Moved from Proposed on 2026-09-30: access by link with a time-limited token, `badge_code`, the per-site override of the waiting period, and the expiry of a single arrival when the waiting period ends (see docs/schema/visitors.md).
- The permission matrix in "Groups and permissions" is approved.

## Proposed (unconfirmed)

- The email requirement per visit type is checked on the server, not only in the form. -- Moved to Decided 2026-10-31 (Visits, Required fields; docs/app.md Y8).
- Whoever receives a parcel at the gate needs an account in `hosts` at that site, including warehouse staff.
- On a document match where the name differs, the system flags the case for review and does not link automatically.
- Tablet hygiene: the number field is masked, never echoed back after saving, and the screen is cleared between visitors.
- The second reminder is not sent if the participant is already marked departed, including by the automatic check-out.
- A separate role for an escort from another site. Not built now.
- An audit log of platform_admins support access.
- Occasional contractors remain in Visitors. Permanent contractors are not visitors: they belong to the Permanent Contractors module and stay outside Visitors (see docs/modules/permanent-contractors.md).

## Open questions

1. Where do clients, sites, assignments, hosts and site settings (automatic check-out time, working hours, retention) live: an always-on platform core, or Site Governance? -- Closed 2026-09-20: platform core, see docs/access-model.md, Decided.
2. Project open question 3: a host who is site-responsible for several sites, host at all of them or at one? -- Closed 2026-09-20: void, see docs/access-model.md.
3. Project open question 4: can the same person be in different subgroups on different sites? -- Closed 2026-09-20: no, see docs/access-model.md.
4. Legal review before the first client: the 1-year retention of the document number and its purpose (evidence in disputes), the roles (client as controller, ATRIUM as processor), and rules on national identity numbers (the number field must not accept a CNP). Added 2026-10-02: the 30-day grace period before a module purge (docs/schema/activation.md) and the 24-month retention of the audit log (docs/schema/core.md).
5. Protection of the stored number: application-level encryption or not. -- Closed 2026-10-01: only a keyed hash is stored, see Decided, Protection of the number. Project open question 6 is answered for Visitors (keyed hash of the full number, never displayed, 1 year) pending item 4.
6. `delete_after` for visitors has no value yet, and it is not defined who triggers anonymization. -- Closed 2026-10-01: replaced by `last_activity_at` and the retention setting R; a daily pg_cron job anonymizes. See Decided, Retention and anonymization.
7. Retention of phone and vehicle plate. -- Closed 2026-10-01: phone follows the visitor, vehicle plate follows the visit, no separate setting. See Decided, Retention and anonymization.
8. Contractors: permanent contractors are outside Visitors and have no gate or check-in (docs/modules/permanent-contractors.md). Muster -- Closed 2026-09-21: Emergency Response owns an instantaneous on-site snapshot built from active modules' registries at the moment of declaration, not a shared always-on list; see docs/modules/emergency-response.md. How a person who was a visitor becomes a permanent contractor is only proposed in the Permanent Contractors sheet.
9. Default visit types per zone (office, gate) and the required fields of each.
10. Languages of the GDPR notice at the gate (project open question 8, i18n).

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | See the document number, in any interface or in the database: only its keyed hash is stored. |
| client-admins | Global module settings: visit types, required fields, message templates, default automatic check-out time and working hours, number retention, the retention R of visitor and visit data, whether office walk-ins are allowed, the text of the GDPR notice (added 2026-10-31, docs/app.md F4 and F5). Manage the per-site overrides of every site of the client (added 2026-10-03). Read all visits of the client. Pre-register office-zone visits at any site of the client, with the host chosen from that site's hosts; edit and cancel the visits they created (added 2026-10-03, BACKLOG.md, IDEA-016). Anonymize or delete a visitor, export. Search by document number and receive the visitor and their visits, without the number. | Modify visits they did not create. Approve or refuse an arrival. Check in or check out a visitor. See other clients. See the stored number. |
| site-responsibles | Manage visits at their sites (create, edit, cancel, check-in, check-out). Read visitors who have visits at their sites. Override per site the number retention and the retention R of visits, only by shortening, and the automatic check-out time and working hours, freely within the limits (changed 2026-10-03, docs/schema/core.md, Module settings). Override per site the host-approval waiting period, and whether office walk-ins are allowed (added 2026-10-31, docs/app.md F4). See the reason for a refused arrival at their site. | Change client-level defaults. See visitors or visits of other sites. Approve or refuse an arrival on the host's behalf. |
| reception | Office-zone visits: pre-registration, walk-in, check-in, badge, check-out for a visitor who forgot. See today's and tomorrow's visits and who is on site, including gate visitors. Register gate-type visits at their own site. | Edit or cancel a visit (changed 2026-10-24, Sprint 4, unit 6). Enter the document (the visitor does). Read the number. See old history. Export. Anonymize. Approve or refuse an arrival, or see a refusal reason (sees only that the participant was refused). |
| security | Gate-type visits: walk-in, check-in and check-out by the agent. Enter name, company, plate, mandatory host (from the site's hosts), optional phone and the driver's document number (write only). The driver ticks the GDPR notice on the post screen, with `accepted_via`. See the full on-site list (name, company, host, times), without contact data. | Read the number after saving. See email or phone of office visitors. Create office-zone visits. Edit or cancel a visit (changed 2026-10-24, Sprint 4, unit 6). Export. Approve or refuse an arrival, or see a refusal reason (sees only that the participant was refused). |
| hosts | Create and pre-register visits where they are host. Edit and cancel their own visits. Receive notifications, including at gate check-in. Autofill by exact email (name, company, phone, language only). Approve or refuse an arrival for their own visits, with a reason required on refusal. | See other hosts' visits. See visitors with no visit to them. Read documents. |

Visitor (no account): at reception, enters their own document on the tablet, accepts the GDPR notice and scans the badge QR for check-out. Access by link uses a time-limited token tied to their `visit_participants` row (decided 2026-09-30, docs/schema/visitors.md). Can do nothing outside their own visit.

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `visitors` | External person, unique per client | client |
| `visitor_contacts` | Email and phone of a visitor, in their own row so that RLS can hide them; deleted at anonymization | visitor, client |
| `visitor_identity_documents` | Identity documents of a person, used for recognition. The number is never displayed. | visitor, client |
| `visits` | The visit: one host, one site, one purpose, one time window | client, site, host (assigned as host on that site), `visit_types` |
| `visit_participants` | One person at one visit: invitation, status, company at the visit, vehicle plate, `badge_code` | visit, visitor |
| `visit_types` | Configured by client-admins: name, zone (office or gate), required fields | client |
| `visit_arrivals` | One participant on one site-local day: host approval, gate result, check-in, check-out, `checkout_method` | participant |
| `host_refusal_reasons` | Per-client catalog of refusal reasons | client |
| `participant_refusals` | The host's refusal of a participant, with its reason; hidden from `reception` and `security` | participant, reason |
| `participant_access_tokens` | Hashed link tokens for pre-registration and check-out by email | participant |
| `visitor_privacy_notices` | The privacy notice of the client, one row per version, never changed | client |

Owned by other modules: `visitor_compliance_records` (Compliance), `visitor_hse_records` (HSE), the blacklist (Security Management).

## Dependencies

Visitors depends on no other module and can run without any of them. Compliance, HSE and Security Management attach to it through gates at check-in and are not required. Emergency Response does not depend on it either: it only reads a snapshot from Visitors, which is always active (see docs/modules/emergency-response.md). Permanent Contractors does not depend on Visitors (see docs/modules/permanent-contractors.md).

## Main flows

Built in Sprint 6 in steps, each with its own class 2 list (docs/app.md, F1): 6a scheduled visits, 6b the arrival at reception with host approval, 6c the office walk-in, 6d the gate walk-in; later the link (6e), the tablet (6f) and the jobs (unit 7). Each step records its flow here.

- 6a, scheduled visits (decided 2026-10-31, docs/app.md Y4 to Y12): a host, a site-responsible or a client-admin creates an office visit at `/visits/new` with one to 20 participants, each found or created by exact email (the autofill fills the form); the visitors with an email get the invitation, and the host is told when someone else acts on his visit. Editors change the dates, times, type (within its zone), purpose and, except a host, the host; they add or cancel participants and cancel the visit.
- 6b, the arrival at reception (decided 2026-11-01, docs/app.md J1 to J14): `reception` (or a site-responsible) shows the privacy notice of the client and records the acceptance of the visitor, then sends the arrived participants of a visit to the host in one step; the host approves, or refuses with a reason, at `/approvals`, from the link of his email; `reception` renews or ends a wait that ran out, and checks visitors in and out. Unit 11 holds the database side; the interface is the second commit of the step.
- 6c, the office walk-in (decided 2026-11-11, docs/app.md AA1 to AA13): `reception` registers an office visit at `/arrivals/new`, for today (a walk-in) or a later day, with the host among the hosts of the site and one to 20 participants (the autofill without the phone). The database refuses a walk-in where `office_walk_ins_allowed` is false. A walk-in sends no email at its creation: its participants start on the board with the notice, then the host is notified as in 6b. The board also shows tomorrow, read only. Unit 12 holds the database side; the interface is the second commit of the step.

## Links

- docs/README.md
- docs/access-model.md
- BACKLOG.md, TODO / Ideas: IDEA-005 (muster exception) and IDEA-006 (ID card reader)
