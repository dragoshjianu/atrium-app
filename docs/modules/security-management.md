# Security Management

Status: draft
Last updated: 2026-09-20

## Purpose

Security Management keeps the blacklist: people who are denied access to a client's sites. It supplies the blacklist gate that Visitors checks at check-in. It does not own any of the gate/reception operational flow (that is Visitors, run by the `security` group).

## Decided

Only items approved by the owner on 2026-09-20.

- The blacklist is scoped per client, not per site. A ban applies to all of the client's sites.
- Only `client-admins` can add, edit or remove blacklist entries.
- A blacklist entry has an FK to an existing `visitors` row. There is no proactive blacklist for people who have never been a visitor; a ban is created from a visitor who already exists in the system (for example after an incident during a visit).
- Matching happens the same way document numbers already do in Visitors: server-side, at check-in, against the visitor identity. Nobody browses a list manually.
- When check-in is attempted for a blacklisted visitor, it is blocked. The site-responsibles of that site and the client-admins of that client are notified immediately by email, using the same email infrastructure (Resend, per the project stack) already used for Visitors' reminder emails.
- No separate security-incidents table in this module for now; the blacklist is the only owned data.

## Proposed (unconfirmed)

- Blacklist entries do not expire automatically; they stay active until a client-admin removes them. A time-limited ban (end date) could be a future add-on, similar in spirit to the Visitors muster exception.
- Blacklist changes (add/remove, who, when, why) are covered by the general platform_admins audit log idea already proposed in the Visitors sheet (IDEA-007 pattern), not by a bespoke log built here.
- The `reason` field on a blacklist entry is free text, visible only to client-admins.

## Open questions

1. Legal review before the first client: storing a `reason` for a ban can contain allegations against a named person - defamation/GDPR exposure, similar in kind to the identity-document retention review already flagged in Visitors.
2. Whether a blacklist entry should support an expiry date is deferred to when muster-exception-style add-ons are prioritized.

## Groups and permissions

| Group | Can do | Cannot do |
|---|---|---|
| platform_admins | Access to all data, strictly for support. Limits are contractual. | Nothing beyond what a support case requires. |
| client-admins | Add, edit, remove blacklist entries. See the reason field. See all blacklist activity for their client. | See other clients' blacklists. |
| site-responsibles | Receive a notification when a check-in is blocked for a blacklisted visitor at their site. | Edit blacklist entries. See the reason field. |
| reception | Nothing related to the blacklist - a blocked check-in looks like any other check-in failure. | See blacklist entries or reasons. |
| security | Nothing related to the blacklist - a blocked check-in looks like any other check-in failure. | See blacklist entries or reasons. |
| hosts | Nothing related to the blacklist. | See blacklist entries or reasons. |

## Owned tables

| Table | Purpose | Key relations |
|---|---|---|
| `blacklist_entries` | A ban on a specific visitor, client-wide | client, visitor (FK to `visitors`), created_by (client-admin) |

## Dependencies

Security Management depends on Visitors (the visitor must already exist first). Visitors depends on Security Management only through the check-in gate - a soft, optional dependency; without this module, no blacklist check happens at check-in.

## Main flows

Not written yet. Candidate flow to detail: blocked check-in at gate or reception when the visitor is on the blacklist (block, then notify).

## Links

- docs/modules/visitors.md
- docs/access-model.md
- docs/modules/_template.md
