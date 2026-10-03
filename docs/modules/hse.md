# HSE

Status: draft
Last updated: 2026-10-03

## Purpose

HSE keeps safety induction and certification requirements for people who need site access, and the gates that check them. For this sprint, its concrete roles are the induction/certification gates for Visitors and the certification records of permanent contractors (see Decided); HSE tracking for employees is out of scope for now (see docs/modules/workforce.md). Induction to visitors is delivered and validated by HSE staff on site, not accepted by the visitor (decided 2026-09-28); this needs a new `hse` group, see Groups and permissions.

## Decided

Only items approved by the owner on 2026-09-20.

- Whether a visit type requires an induction is a per-`visit_types` flag, configured by `client-admins` - the same mechanism already used for required fields.
- Induction is delivered on site and validated by HSE staff, in the `hse` group; the visitor takes no action (decided 2026-09-28, replaces the earlier click-through model). Validity is 365 days by default from the validation date, configurable per client by `client-admins`.
- Each `hse` account is assigned to exactly one site, individual and not shared - the same pattern as `hosts` and `site-responsibles` (decided 2026-09-28; see Open questions 8).
- A visitor is compliant for a visit when their last induction validity date is on or after the visit's `expected_end_date` (visitors.md, Visits); this rule also applies to visitor certifications with an expiry date, replacing the check-in-only check below where the two conflict. If not compliant, HSE induction is mandatory before check-in (decided 2026-09-28).
- Visitor certifications (for example "confined space certified") are managed only by `client-admins`. Contractor certifications follow the rules added below.
- A certification has an expiry date. At check-in, the server checks the certification is still valid for any visit type that requires it; an expired certification blocks check-in the same way an unaccepted NDA or a blacklist hit does.
- Inductions and certifications live in `visitor_hse_records`, owned by HSE alone, as already referenced from the Visitors and Compliance sheets.
- HSE also keeps the qualification and certification records of permanent contractors (see docs/modules/permanent-contractors.md). Contractors have no visits, so the visit-based rules above (visit types, check-in gate) do not apply to them.
- Each client has a catalog of certification types, managed by `client-admins`. A type has at least a name and whether it expires; the exact fields are set in the schema session.
- A contractor certification (`contractor_hse_records`) refers to a type from the catalog and has an obtained date, an expiry date (if the type expires) and an optional free-text reference. No files or scans are stored.
- The status of a contractor certification (valid, expiring soon, expired) is computed from its expiry date and never entered manually. Certifications of inactive contractors generate no expiry alerts.
- Expiry alerts for contractors are sent by email (Resend) to the HSE address list, at expiry and before expiry. The warning period is configurable per client by `client-admins`; its default is 30 days (decided 2026-10-03, Sprint 2, task 7). There is no blocking and no "suspended" state in ATRIUM. The contractor receives nothing, having no account.
- The HSE address list is plain email addresses with no ATRIUM account. It is set at client level; a site can have its own list, which replaces (does not extend) the client list. Only `client-admins` manage it. The register shows a visible warning when a site has no effective address.
- The alert email is minimal: contractor name, certification type, date, link to the register.
- Contractor certifications are entered and edited by `client-admins` (all sites of their client) and `site-responsibles` (their own site only); every change is recorded in the core audit log. Hosts, reception and security have no access to contractor records.
- `contractor_hse_records` and `visitor_hse_records` are dependent records: they follow their subject. They are deleted when the contractor or the visitor is deleted or anonymized, and when Permanent Contractors is purged, even if HSE stays active (decided 2026-10-02, docs/schema/activation.md, Grace period and purge).

## Proposed (unconfirmed)

- Which specific certifications exist and which visit types require them is left to be configured per client; no default catalog is proposed now.
- HSE's remit for employees (training matrices, recurring refreshers) is out of scope for now: docs/modules/workforce.md (Decided, 2026-09-23) defers it. Its remit for Permanent Contractors is defined in Decided above.

## Open questions

1. What HSE owns beyond induction/certification and the permanent contractors' records is undecided, including whether and when it covers employees.
2. Whether an expiring visitor certification should trigger a proactive reminder (email) before it lapses, similar to Visitors' check-out reminders, or only block passively at check-in, is open.
3. How the certifications a visit type requires are defined for visitors is not specified in this sheet; whether the new certification type catalog also serves visitors is open.
4. The default value of the warning period before expiry (the setting itself is decided; no value has been proposed yet). -- Closed 2026-10-03: 30 days, see Decided.
5. There is no notion of a mandatory certification: ATRIUM alerts only for certifications that were entered, so a missing one is not flagged.
6. Legal review before the first client: same bucket as the NDA and blacklist-reason reviews already flagged, for any liability tied to relying on a self-reported or uploaded certification without independent verification. Also the contractor certification data (names, certification types, dates) held for people who have no account.
7. Neither the induction text nor its version is stored anywhere: `visitor_hse_records` records only validations, and no Decided item or table says who configures the induction wording or where it lives. To be resolved at the schema session, alongside Compliance's equivalent gap (open question 4 there).
8. Can one `hse` account cover more than one site? -- Closed 2026-09-28: one account per site, individual, the same pattern as `hosts` and `site-responsibles`; see Decided. If this proves too heavy for a small HSE team covering several sites, a client-level `hse` role is a candidate change, not decided now.

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | Nothing beyond what a support case requires. |
| client-admins | Configure which visit types require induction. Set the induction validity period (default 365 days). Add, edit, remove visitor certifications and their expiry dates. See all records for their client. Manage the certification type catalog, the HSE address list and the warning period. Enter and edit contractor certifications at all sites of their client. Create `hse` accounts for their sites. | See other clients' records. Validate an induction (only `hse` accounts do). |
| site-responsibles | See whether a visitor at their site has a valid induction/certification, as part of visit status. Enter and edit contractor certifications for their own site. | Configure induction requirements or visitor certifications. Manage the certification type catalog, the HSE address list or the warning period. Act on contractors of other sites. Validate an induction (only `hse` accounts do). |
| reception | See whether a visitor's induction/certification is valid, as part of visit status; cannot override an expired certification. | Configure induction requirements or certifications. Validate an induction. See other sites' records. |
| security | See whether a visitor's induction/certification is valid, as part of visit status; cannot override an expired certification. | Configure induction requirements or certifications. Validate an induction. See other sites' records. |
| hosts | Nothing related to HSE. | Configure induction requirements or certifications. See records. Validate an induction. |
| hse | Deliver induction on site and validate it for a visitor, at their own site; each account is assigned to exactly one site, individual (not shared). See induction/certification status for their site. | Configure induction requirements or the certification catalog. See other sites' records. Act on contractor certifications. |

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `visitor_hse_records` | Induction validation records (validated by, when, valid until) and certification records, with expiry where applicable | client, visitor (FK to `visitors`), `hse` account (FK, who validated) |
| `certification_types` | Per-client catalog of certification types (name, whether it expires) | client |
| `contractor_hse_records` | Certifications of permanent contractors: type, obtained date, expiry date, optional reference | client, contractor (FK to `contractors`), certification type |
| `hse_notification_addresses` | Email addresses that receive contractor certification alerts, at client level with optional site-level override | client, site (optional) |
| `hse_client_settings` | Client-level HSE settings: `induction_validity_days` (default 365) and `expiry_warning_days` (default 30), no site override (decided 2026-10-03, docs/schema/core.md, Module settings) | client |

Table names are working names, to be confirmed in the schema session. The warning period and the induction validity are client-level settings in `hse_client_settings`.

## Dependencies

HSE depends on Visitors (the visitor must exist first). Visitors depends on HSE only through the check-in gate - the same soft, optional pattern as Security Management and Compliance; without HSE active, no induction/certification gate is enforced. The contractor part of HSE does not depend on Visitors: its subject is the register in Permanent Contractors, and the two modules do not require each other (see docs/modules/permanent-contractors.md). Visitors is always active for every client and cannot be deactivated (decided 2026-09-23, docs/access-model.md), so the visitor part of HSE can always rely on it.

## Main flows

Not written yet. Candidate flows to detail: on-site induction delivery and validation by HSE staff, and a blocked check-in due to an expired or missing certification or induction validity (decided 2026-09-28).

## Links

- docs/modules/visitors.md
- docs/modules/compliance.md
- docs/modules/permanent-contractors.md
- docs/access-model.md
- docs/modules/_template.md
