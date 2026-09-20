# HSE

Status: draft
Last updated: 2026-09-20

## Purpose

HSE keeps safety induction and certification requirements for people who need site access, and the gates that check them. For this sprint, its only concrete role is the induction/certification gates for Visitors; broader HSE tracking (Workforce, Permanent Contractors) is out of scope until those modules define their own needs.

## Decided

Only items approved by the owner on 2026-09-20.

- Whether a visit type requires an induction is a per-`visit_types` flag, configured by `client-admins` - the same mechanism already used for required fields.
- Induction is a click-through acceptance, the same mechanism as the NDA in Compliance. No quiz or video-completion tracking.
- When the induction version changes, previously accepted visitors are not grandfathered. At their next check-in, if they have not accepted the current version, they must accept it again before check-in proceeds - the same rule as Compliance's NDA.
- Certifications (for example "confined space certified") are managed only by `client-admins`.
- A certification has an expiry date. At check-in, the server checks the certification is still valid for any visit type that requires it; an expired certification blocks check-in the same way an unaccepted NDA or a blacklist hit does.
- Inductions and certifications live in `visitor_hse_records`, owned by HSE alone, as already referenced from the Visitors and Compliance sheets.

## Proposed (unconfirmed)

- The induction acceptance flow uses the same touchpoints already decided for the NDA/GDPR notice in Visitors (tablet, email pre-registration), not a separate flow.
- Which specific certifications exist and which visit types require them is left to be configured per client; no default catalog is proposed now.
- HSE's broader remit for Permanent Contractors and Workforce (training matrices, recurring refreshers) is deferred entirely to those modules' own sheets.

## Open questions

1. What HSE owns beyond induction/certification, once Permanent Contractors and Workforce are scoped, is undecided.
2. Whether an expiring certification should trigger a proactive reminder (email) before it lapses, similar to Visitors' check-out reminders, or only block passively at check-in, is open.
3. Legal review before the first client: same bucket as the NDA and blacklist-reason reviews already flagged, for any liability tied to relying on a self-reported or uploaded certification without independent verification.

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | Nothing beyond what a support case requires. |
| client-admins | Configure which visit types require induction. Add, edit, remove certifications and their expiry dates. See all records for their client. | See other clients' records. |
| site-responsibles | See whether a visitor at their site has a valid induction/certification, as part of visit status. | Configure induction requirements or certifications. |
| reception | Present the induction acceptance step at check-in; cannot skip it or override an expired certification. | Configure induction requirements or certifications. See other sites' records. |
| security | Present the induction acceptance step at gate check-in; cannot skip it or override an expired certification. | Configure induction requirements or certifications. See other sites' records. |
| hosts | Nothing related to HSE. | Configure induction requirements or certifications. See records. |

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `visitor_hse_records` | Induction acceptance and certification records, with expiry where applicable | client, visitor (FK to `visitors`) |

## Dependencies

HSE depends on Visitors (the visitor must exist first). Visitors depends on HSE only through the check-in gate - the same soft, optional pattern as Security Management and Compliance; without HSE active, no induction/certification gate is enforced.

## Main flows

Not written yet. Candidate flows to detail: induction acceptance at check-in (including re-acceptance on version change), and a blocked check-in due to an expired or missing certification.

## Links

- docs/modules/visitors.md
- docs/modules/compliance.md
- docs/access-model.md
- docs/modules/_template.md
