# ATRIUM: Backlog

Last updated: 2026-09-30

How to read this file:
- Decided items are approved by the owner. Proposed items are recommendations awaiting the owner's decision. Open items are unanswered questions.
- An idea moves from TODO / Ideas to Backlog only when the owner decides it is useful and feasible. Nothing is promoted automatically.
- Constraint: pricing is deferred. Do not propose tiers, prices or plan limits until the owner asks.

## Backlog (approved, not yet scheduled)

In intended order of execution.

1. Install the `supabase` skill from the already downloaded supabase/agent-skills archive, before the first migration.
2. Add `CLAUDE.md` to the repo, run `supabase init` and link the local project to `atrium-dev`, before the first migration.
3. Write the custom skills `supabase-schema-review` and group-based RLS, after open questions 3 to 5 are answered and the first migrations are tested.
4. Scaffold the Next.js app after the schema is approved.
5. Rotate all API keys at the end of the project (owner's rule: no immediate rotation after an accidental exposure).

## TODO / Ideas (not decided)

Claude adds ideas here as they come up. Format:
`- [IDEA-NNN] description | module: <module or general> | source: <date, session> | status: proposed / approved (moved to Backlog) / deferred / rejected (reason)`
Rejected ideas stay listed so they are not proposed again.

- [IDEA-001] Evaluate an OS-level sandbox and/or a PreToolUse hook for Claude Code on Windows before any secret key is stored on disk | module: general | source: 2026-09-20, session 1 | status: proposed
- [IDEA-002] Move the Supabase project to a paid plan before the first real data (the Free plan pauses inactive projects and offers no downloadable backups) | module: general | source: 2026-09-20, session 1 | status: proposed
- [IDEA-003] Check whether the project already uses Supabase JWT signing keys instead of the shared JWT secret | module: general | source: 2026-09-20, session 1 | status: proposed
- [IDEA-004] Integration with the client's directory, to be clarified later | module: general | source: 2026-09-20, session 1 | status: deferred (absorbed into docs/modules/workforce.md open question 4 - sync adapter, 2026-09-25)
- [IDEA-005] Muster exception (paid add-on for the client, pricing undefined): at the automatic check-out time everyone appears departed; add an option so that participants whose visit window ends after the cut-off are not checked out automatically and stay on the on-site list, for muster. Requested by the owner as a later add-on | module: visitors | source: 2026-09-20, docs/modules/visitors.md | status: proposed
- [IDEA-006] ID card reader (paid add-on for the client, pricing undefined): read the identity document with a reader instead of typing the number manually, which removes typing errors. Until then the number is typed manually. Requested by the owner | module: visitors | source: 2026-09-20, docs/modules/visitors.md | status: proposed
- [IDEA-007] Audit log of platform_admins support access: record when and why a platform admin accessed client data for support. Proposed by Claude, not requested by the owner; the contractual side stays the owner's decision | module: general | source: 2026-09-20, docs/modules/visitors.md (Proposed) | status: proposed
- [IDEA-008] Certificate scan for contractor certifications: optionally attach a scan of the certificate to a contractor certification (private storage, retention rules, and a legal basis for people who have no account). Deliberately left out of the first version: contractor certifications store metadata and an optional free-text reference only | module: hse | source: 2026-09-20, docs/modules/hse.md | status: proposed
- [IDEA-009] Add a `.gitattributes` with `* text=auto eol=lf` to normalize line endings and remove the LF/CRLF warnings on Windows (concrete case: `BACKLOG.md` itself drifted from LF to CRLF during session 11 via `git checkout --`) | module: general | source: 2026-09-23, session 6 | status: proposed
- [IDEA-010] Site structure in the platform core: zones, buildings and assembly points per site. Nothing defines them today (a visit type has a zone attribute, office or gate; Emergency Response assumes one open muster per site, open question 5). It would be an extension of the core, not a module, because several modules would reference it. Raised when Site Governance was dropped as a module | module: general | source: 2026-09-23, session 7 | status: proposed
- [IDEA-011] Deactivatable Visitors: let a client switch Visitors off. Today Visitors is always active (decided 2026-09-23, docs/access-model.md), so a client that wants only Permanent Contractors and the contractor part of HSE still has Visitors active. Deactivation would need activation rules between modules (for example blocking it while a dependent module is active) | module: visitors | source: 2026-09-23, session 8 | status: proposed
- [IDEA-012] Self-service module activation: let `client-admins` activate and deactivate the optional modules for their own client, instead of only `platform_admins`. Today only `platform_admins` do it (decided 2026-09-23, docs/access-model.md), as account configuration recorded in the core audit log. Self-service would need rules for module dependencies, for what happens to a module's data on deactivation (docs/access-model.md, open question 7) and for commercial limits, which are not defined yet | module: general | source: 2026-09-23, session 9 | status: proposed
- [IDEA-013] Single-link GDPR+NDA acceptance, for scheduled visits and walk-ins: the link opens a page listing GDPR (always) and NDA (if Compliance active), with one explicit accept button; each part still writes its own record (`visitors`, `visitor_compliance_records`) with its own version and timestamp. The invitation email is always sent; the link is included only if a required acceptance is missing at send time, with no retrigger on a later version change. GDPR follows the same reacceptance-on-version-change rule as NDA. Walk-in registration at `reception` follows the same missing-acceptance check; the visitor accepts on the reception tablet or via the emailed link on their own device. Induction removed from this link 2026-09-28: it is delivered and validated on site by HSE staff, not accepted by the visitor (docs/modules/hse.md, Decided) | module: visitors | source: 2026-09-24, session 11; induction removed 2026-09-28, session 12 | status: approved 2026-09-30 (link token in docs/schema/visitors.md, Sprint 2 task 3)
- [IDEA-014] Short-notice acceptance as an alternative to full induction, on its own per-`visit_types` flag, separate from the induction flag: a type with a short-notice text configured (candidate: interview candidate, courier, truck driver) shows the short notice instead of requiring full HSE induction; acceptance is a tap on an explicit button by the visitor, no drawn signature stored, recorded with its own version and timestamp - a visitor acceptance, not an HSE validation, so no `hse` account needs to be present. Delivered on the tablet or printed and handed over by `reception` or `security`; at the gate it reuses the existing GDPR gate screen and `accepted_via` mechanism, with the paper copy as an informational handout only, not itself an acceptance channel. Revised 2026-09-29 to separate it from the induction flag and mechanism, which as of 2026-09-28 is delivered and validated on site by HSE staff, not accepted by the visitor (docs/modules/hse.md, Decided); where the acceptance record is stored is left to the schema session | module: hse | source: 2026-09-24, session 11; revised 2026-09-29, session 12 | status: proposed
- [IDEA-015] Host approval gate: a visitor does not enter without the approval of the visit's host, even when the visitor is not on the blacklist and even when the host created the visit. It applies at both entry points (`reception` for people, the `security` gate for vehicles), to every participant and on every arrival: in a multi-day visit the host approves each day. Only the host approves or refuses, from their own account: the notification email (Resend) links to the application, where the host has Approve and Deny buttons; hosts also get a web area. `reception` and `security` cannot decide for the host. They contact the host and, when the waiting period ends without an answer, tell the visitor to come back another day or to contact the host beforehand. The waiting period (example: 25 minutes from the host notification) is a client setting with an optional per-site override. A refusal needs a reason chosen from a per-client catalog (no free text). It covers the whole visit for the refused participants (all days; the host may refuse one, several or all participants) and has no effect on other visits or on the visitor; a blacklist entry is a separate action, only on explicit request. Replaces the lighter reading logged in session 11 (sequencing only, no hard gate). Proposed, not confirmed: an expired waiting period in a multi-day visit expires only that arrival and returns the participant to expected while days remain; `site-responsibles` edit the per-site waiting period for their own site | module: visitors | source: 2026-09-24 request, decided in chat 2026-09-28, session 12 | status: approved 2026-09-28 (docs/modules/visitors.md, Decided; schema in docs/schema/visitors.md, 2026-09-30)
- [IDEA-016] Let `client-admins` create visits at any site of their client, choosing the host from that site's host list, in addition to the existing creators (`hosts` for their own visits, `site-responsibles` for their own site, `reception`/`security` for their types). The visit's host-on-site rule (visitors.md, Decided) is unchanged; only who can create is extended | module: visitors | source: 2026-09-24, session 11 | status: proposed
- [IDEA-017] Reception PC validation view: instead of mirroring the tablet screen, the PC shows the data the visitor entered (name, company, phone — never the identity document number, per Decided) for `reception` to check; a Validate button notifies the host, on the existing notification path | module: visitors | source: 2026-09-24, session 11 | status: proposed
- [IDEA-018] Feature-level activation, extending IDEA-012: today the toggle is per module (`platform_admins` only). Extend to per-feature, with an activatable/deactivatable flag per feature (project convention is snake_case, so `is_active`) and, for each feature, an explicit decision on who may toggle it (`platform_admins`, `client-admins` or `site-responsibles`). Needs a feature registry and touches access-model.md open question 7 (what a deactivation keeps, hides or deletes); for the schema session | module: general | source: 2026-09-24, session 11 | status: proposed
- [IDEA-019] Backup host (optional feature): a delegate who may approve or refuse arrivals when the host is absent (leave, phone off). Not required: without it, an unanswered approval ends after the waiting period and `reception` or `security` send the visitor away (IDEA-015). Candidate constraints, not decided: the delegate is a `hosts` account of the same site, named by the absent host or by a `site-responsibles`; `reception` and `security` can never be delegates; the decision records the delegate as actor. Candidate for the feature registry (IDEA-018). Requested by the owner as an optional extra | module: visitors | source: 2026-09-28, session 12 | status: proposed
- [IDEA-020] Microsoft sign-in (Entra ID SSO) as an additional login method for client users. Deferred: for development and testing every group signs in with email and password, without SSO, Entra ID or Microsoft 365 accounts (owner decision 2026-09-28, which replaces the earlier wish for SSO as the default login). If built it needs a decision on clients without Microsoft 365 (email and password stays), a login method for the shared `reception` and `security` accounts, and a check of the current Supabase documentation for SSO requirements | module: general | source: 2026-09-28, session 12 | status: proposed
- [IDEA-021] Microsoft Teams as an extra notification channel for the host approval gate (IDEA-015), with direct Approve and Deny inside Teams next to the email with a link to the application. Deferred: the first version has no Microsoft 365 accounts (see IDEA-020). It needs a Microsoft 365 tenant at the client, admin consent and a link between a Teams identity and the host account. It must stay optional: host approval works with email and the web area alone, because Visitors is mandatory | module: visitors | source: 2026-09-28, session 12 | status: proposed
- [IDEA-022] Audit log read access for `site-responsibles`, limited to their own site. In v1 only `platform_admins` (all rows) and `client-admins` (their own client) read the core audit log (decided 2026-09-29, docs/schema/core.md) | module: general | source: 2026-09-29, session 13 | status: proposed
- [IDEA-023] Merge duplicate visitors of one client: combine two rows of the same person (visits, compliance records, history) into one. Duplicates can appear because email is optional and matching without email waits for the sensitive-data decisions (docs/schema/core.md, Visitor identity) | module: visitors | source: 2026-09-29, session 13 | status: proposed
- [IDEA-024] Offboarding of a whole client at the end of the contract: what happens to all modules, to Visitors (which cannot be deactivated) and to the core (users, sites, audit log), in which order and after which period. Deactivating a single module is decided in docs/schema/activation.md (grace period, then purge) | module: general | source: 2026-09-30, session 14 | status: proposed

## Open questions

Questions 1 to 6 come from the project context.

1. What does each module do exactly, which tables does it own and what does it depend on? Can Visitors run without Compliance? -- Closed 2026-09-23: answered by the module sheets in docs/modules/ and by docs/module-map.md. Visitors is mandatory and always active and Compliance is optional, so Visitors runs without Compliance.
2. What can each group do in each module? -- Closed 2026-09-23: the groups x modules matrix is approved as a summary (docs/access-model.md); the module sheets stay authoritative for details.
3. A host who is site-responsible for several sites: host at all of them, or at only one? -- Closed 2026-09-20: void, a site-responsible is now capped to a single site (docs/access-model.md).
4. Can the same person belong to different subgroups on different sites (for example reception at A and host at B)? -- Closed 2026-09-20: no, every individual account (site-responsible, host) is tied to exactly one site (docs/access-model.md).
5. Can a visit at site A have a host from site B of the same client? -- Closed: no, the host of a visit must be assigned as host on the site of the visit (docs/modules/visitors.md, Decided). Marked here 2026-09-23.
6. Policy for sensitive personal data (identity documents): encrypted, partial or hashed? -- Answered for Visitors 2026-09-23: the full number is stored, never displayed and kept 1 year by default, configurable per client (docs/modules/visitors.md, Decided). Two items remain open there: the legal review (open question 4) and the protection of the stored number (open question 5), the latter for the schema session. No other module stores identity documents (docs/modules/permanent-contractors.md, docs/modules/workforce.md).
7. Environments: are dev, staging and prod separate Supabase projects, and when are they created?
8. UI language: the default locale and the supported languages (i18n) are not decided.
9. The five working hypotheses in the project instructions are still unconfirmed and must be validated.

## Technical notes

Tags: Fact = verified from documentation or a test. Proposed = recommendation, not decided.

### Infrastructure

- Fact: Supabase project `atrium-dev`, ref `hgjotebwbnjimaeclkme`, region Central EU (Frankfurt, eu-central-1), compute t3.nano, in the owner's personal organization (Free plan).
- Fact: Data API is enabled. The event trigger `ensure_rls` (function `rls_auto_enable`) is enabled: it turns on RLS for tables created in `public`, without creating policies.
- Fact: "Automatically expose new tables" was left unchecked at project creation. Its effect is not yet verified. Verify on the first migration: a table without explicit grants must return error 42501 from the Data API.
- Fact: only publishable and secret API keys are in use. The legacy `anon` and `service_role` keys were disabled on 2026-09-20 (the documentation says this is reversible). Connection test after disabling: real key HTTP 200, fake key HTTP 401.
- Fact: the Free plan pauses inactive projects after one week, allows 2 active projects and offers no downloadable backups.

### Environment variables

- Fact: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are the names used in the official Supabase Next.js guides. `.env.local` holds only these two values.
- Proposed: the secret key is named `SUPABASE_SECRET_KEY`, is never prefixed with `NEXT_PUBLIC_`, and is added only when server code needs it. Do not use `SERVICE_ROLE` names (deprecated key).
- Fact: some Supabase starter templates read `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY`. When copying template code, check the variable name.
- Rule: every new variable is added to `.env.example` in the same commit as the code that uses it.

### Claude Code

- Fact: `.claude/settings.json` denies `Read(.env)` and `Read(.env.*)` and carves out `Read(!.env.example)`. Verified: the Read tool refused `.env.local` and read `.env.example`.
- Fact: PowerShell `Get-Content` on `.env.local` was also blocked, but the message referred to allowed working directories, so the deny rule as the cause is not proven. OS-level sandbox availability on Windows is not verified.
- Fact: 19 skills are installed in `.claude/skills/`: 18 from Jeffallan/claude-skills (main) and `supabase-postgres-best-practices` from supabase/agent-skills (main), copied on 2026-09-19 and not pinned to a version. The `supabase` skill is downloaded but not installed. `architecture-designer` includes an ADR template in `references/adr-template.md`.

### Product and platform

- Fact: with the new keys, public Realtime connections are limited to 24 hours unless authenticated as a user. Proposed rule: Realtime only for authenticated users (live screens for reception and security).
- Fact: Edge Functions are not in the decided stack. If introduced, API keys must be authorized in code, because `verify_jwt` alone does not authenticate them.
- Proposed: when scaffolding with `create-next-app`, check that `.gitignore` and `.env.example` are preserved or merged, not overwritten.
