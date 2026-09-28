# Compliance

Status: draft
Last updated: 2026-09-28

## Purpose

Compliance keeps legal/contractual requirements and their fulfillment status for people who need site access. For this sprint, its only concrete role is the NDA acceptance gate for Visitors; broader compliance tracking (insurance, licenses, attestations) is out of scope until Permanent Contractors and Workforce define their own needs.

## Decided

Only items approved by the owner on 2026-09-20.

- NDA acceptance is a hard gate at check-in: a visitor cannot check in without accepting the NDA.
- The NDA text and version are configured by `client-admins`, at client level. No site-level override; there is no business reason for a different NDA per site of the same client.
- When the NDA version changes, previously accepted visitors are not grandfathered. At their next check-in, if they have not accepted the current version, they must accept it again before check-in proceeds.
- `visitor_compliance_records` replaces the shared `visitor_qualifications` table from the Visitors sheet for NDA acceptance, and is owned by Compliance alone. HSE's equivalent, `visitor_hse_records`, is defined in docs/modules/hse.md.
- Each acceptance record ties a visitor to a specific NDA version and timestamp, so re-acceptance history is preserved rather than overwritten.

## Proposed (unconfirmed)

- The NDA acceptance flow (where it appears in the check-in sequence, tablet vs. email pre-registration) follows the same touchpoints already decided for the GDPR notice in Visitors, not a separate flow.
- No time-based re-acceptance (for example "re-accept every 12 months" regardless of version) is modeled now; only a version change triggers re-acceptance.
- Compliance's broader remit (insurance certificates, licenses, vendor attestations for Permanent Contractors and Workforce) is deferred entirely to those modules' own sheets. docs/modules/workforce.md (Decided, 2026-09-23) keeps compliance tracking for employees out of scope for now.

## Open questions

1. What Compliance owns beyond NDA is undecided; neither Permanent Contractors nor Workforce assigns anything to Compliance so far.
2. Whether an NDA version change should notify already-accepted visitors proactively by email, or wait passively until their next visit, is open.
3. Legal review before the first client: is a check-in-time click-through NDA acceptance enforceable the same way as a signed document? Same review bucket as the identity-document and blacklist-reason items already flagged.
4. The Decided item above decides that `client-admins` configure the NDA text and version, but no table stores them: `visitor_compliance_records` records only acceptance events and references an NDA version that lives nowhere. To be resolved at the schema session, alongside HSE's equivalent gap (open question 7 there). Note: as of 2026-09-28, HSE induction no longer follows this same acceptance model (docs/modules/hse.md, Decided) - NDA acceptance here is unchanged, by the visitor, on their own action.

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | Nothing beyond what a support case requires. |
| client-admins | Configure the NDA text and version. See all acceptance records for their client. | See other clients' acceptance records. |
| site-responsibles | See whether a visitor at their site has accepted the current NDA, as part of visit status. | Configure the NDA text or version. |
| reception | Present the NDA acceptance step at check-in; cannot skip it. | Configure the NDA text or version. See other sites' records. |
| security | Present the NDA acceptance step at gate check-in; cannot skip it. | Configure the NDA text or version. See other sites' records. |
| hosts | Nothing related to Compliance. | Configure the NDA text or version. See acceptance records. |

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `visitor_compliance_records` | NDA acceptance events: which visitor, which NDA version, when | client, visitor (FK to `visitors`) |

## Dependencies

Compliance depends on Visitors (the visitor must exist first). Visitors depends on Compliance only through the check-in gate - the same soft, optional pattern as Security Management; without Compliance active, no NDA gate is enforced.

## Main flows

Not written yet. Candidate flow to detail: NDA acceptance at check-in, including the re-acceptance path when the version has changed since the visitor's last visit.

## Links

- docs/modules/visitors.md
- docs/modules/security-management.md
- docs/access-model.md
- docs/modules/_template.md
