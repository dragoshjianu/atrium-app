# ATRIUM: Sprints

Last updated: 2026-10-20

Conventions:
- A sprint has a goal, a start date and tasks with a status. It closes when the goal is met, or after at most 2 weeks, after which it is re-planned.
- Each closed sprint gets a short retro (what worked, what to change).
- Done tasks carry the commit hash as evidence.
- A sprint is not a project phase. Phases are not defined yet.

## Current sprint

Sprint 3, Build (see the Sprint log).

## Planned sprints

- Deferred to the first optional-module migration (Compliance/HSE; owner decision 2026-10-06, session 20): the module purge function and its pg_cron job (nothing optional exists to purge in the first slice), and the deletion of `visitor_hse_records` in visitor anonymization (an HSE table).
- Build strategy (owner decision 2026-10-03): slice by slice, not the whole schema first. The first migration is core + activation + module settings + Visitors; every other module gets its schema session right before its own migration. Schema-first still applies per unit: no migration without its complete schema.
- Re-planned from Sprint 2: NDA/induction text and version storage (compliance.md open question 4, hse.md open question 7, docs/schema/visitors.md open question 3 for BACKLOG.md IDEA-014), before the Compliance/HSE migration.

## Sprint log

### Sprint 0, Setup

Goal: infrastructure and hand-off, without application code.
Started: 2026-09-19
Closed: 2026-09-20

- [x] Create the Claude project with the context file as instructions
- [x] Create the local folder and the private GitHub repo with the initial commit (`c64d6a6`)
- [x] Install 19 verified Claude Code skills in `.claude/skills/` (`3a3724e`)
- [x] Add `.gitignore` (`2c80746`)
- [x] Create the Supabase project `atrium-dev` (eu-central-1); configure Data API, automatic RLS and API keys; disable legacy keys (no commit, dashboard work; verified by connection test, 2026-09-20)
- [x] Add `.env.example` (`f27d52b`); `.env.local` created locally and not committed
- [x] Deny Claude Code reading `.env` files (`e632f6c`)
- [x] Create `BACKLOG.md` and `SPRINTS.md` (`f3b358a`)
- [x] Update the Claude project instructions (paths and identifiers are no longer "to be defined") (no commit; verified 2026-09-20)
- [x] Create the `docs/` skeleton (`docs/README.md`, `docs/modules/_template.md`), in English (`8b653cb`)

Retro:
- Worked: checking the current documentation before giving tool-specific instructions (it changed the API key naming, the region choice and the legacy key procedure); guarded commit blocks with numeric checks; deny rule tested functionally, not just written.
- Change: several claims about tool behavior were wrong or unverified and had to be corrected (`git check-ignore` does not report tracked files, `Measure-Object -Line` skips blank lines). Verify semantics before asserting them; prefer `--no-index` and `.Count`.
- Change: too many decisions in one message slowed some steps. One decision table per message.

### Sprint 1, Modules and access model

Goal: module map, the Visitors module sheet first, the access model (groups by modules matrix), and answers to open questions 1 to 6.
Started: 2026-09-20
Closed: 2026-09-24

- [x] Visitors module sheet in `docs/modules/visitors.md` (`811eb54`)
- [x] `docs/access-model.md`: groups, assignment rules and the groups by modules matrix; answers project open questions 3 and 4; decides whether clients, sites and assignments are an always-on platform core or part of Site Governance (`676ec7d`)
- [x] Module sheets for the modules that attach to Visitors: Security Management, Compliance, HSE (in this order); they define the check-in gates, `visitor_compliance_records`/`visitor_hse_records` and the blacklist (Security Management `c63990e`, Compliance `1debfb6`, HSE `e71c399`)
- [x] Module sheets for Permanent Contractors and Emergency Response (closes the contractor items of the Visitors sheet) - Permanent Contractors (`f3ae262`), Emergency Response (`2b61b22`)
- [x] Module sheets for Workforce and Site Governance (Workforce `4f6a612`; Site Governance dropped as a module, decided 2026-09-23, `08b348d`)
- [x] Module map: dependencies and which module runs without which (written last, as a synthesis of the sheets) (`docs/module-map.md`, `5e3b61e`)

Retro:
- Worked: writing the module map last, as a synthesis of the sheets, and checking it against them before approval (five matrix cells were corrected); strict Decided / Proposed / Open questions separation, each closed question carrying its date and a pointer to the answer; guarded commits with numeric gates and raw output (the raw diff exposed an off-by-one that had overwritten a blank line).
- Worked: closing the sprint goal by checking each project open question against the repo instead of from memory (question 5 was already answered in the Visitors sheet, question 6 only in part). Change within this: read the Decided section before claiming that a question has no answer, because the first grep missed the explicit line.
- Change: an expected value must never come from the report of the script being verified; a conditional edit whose state is already known from the read-only part is removed from the prompt.
- Change: the closing summary of Claude Code is not evidence (it miscounted table columns); ask for raw output blocks.
- Change: a gate for "anything other than the expected list" needs an exact pattern; check line endings with `cat -A file` or by counting CR bytes with `tr`, not with `sed | cat -A` (sed strips CR) and not with a grep count on a CR pattern (it returned 0 on a CRLF file in the Claude Code shell).
- Change: plan one unit per session; context reached about 76% in sessions 7 to 9.

### Between sprints, session 12 doc revisions

Visitors and HSE doc rework for the owner's 2026-09-24 host approval / multi-day visit requests, decided in chat 2026-09-28 to 09-29. No sprint goal; recorded here for the commit trail.

- Rewrote IDEA-015 as a host approval gate (was a lighter host-notification reading); logged IDEA-019 to IDEA-021 (`d7fcc32`)
- `visitors.md`: host approval section, multi-day visit cycle, `expected_end_date`, badge valid for the whole visit (`9332ac6`)
- `hse.md`: induction delivered and validated on site by a new `hse` group, no longer a visitor click-through (`c6e715d`)
- `compliance.md`: noted HSE induction no longer shares the NDA acceptance model (`29bf9a3`)
- `BACKLOG.md`: dropped induction from IDEA-013's link (`327043e`)
- `access-model.md`: added the `hse` group and matrix row (`fbb1e44`)
- Moved check-in gate order into `visitors.md` as the decided source, aligned `hse` account-scope wording, updated `access-model.md` note and matrix heading (`f6975db`)
- Separated IDEA-014's short-notice acceptance from the induction flag and mechanism (`0512e7f`)

### Sprint 2, Schema

Goal: schema for the platform core and module/feature activation; the Visitors module (including the host approval gate, multi-day visits and IDEA-013's link token); personal-data protection decisions (document number, phone, vehicle plate, `delete_after`); NDA/induction text and version storage; the IDEA-016 permission change.
Started: 2026-09-29
Closed: 2026-10-03

- [x] Core schema: `clients`, `sites` (with time zone), users, site membership, module activation, audit log; how timestamps are stored; validate working hypotheses 1-5 (project instructions, Ipoteze de lucru). Done 2026-09-29, session 13: docs/schema/core.md (commit 48bb4d1)
- [x] Module/feature activation schema: IDEA-011, IDEA-012, IDEA-018 (feature registry); access-model.md open question 7 (module deactivation). Done 2026-09-30, session 14: docs/schema/activation.md (commit abfb53b)
- [x] Visitors schema: `visitors`, `visit_participants`, `visit_types`, `badge_code`, a per-arrival table for multi-day visits; IDEA-013's link token; the host-approval and multi-day state model (visitors.md, Check-in order). Done 2026-09-30, session 15: docs/schema/visitors.md (commit e58801b)
- [x] Sensitive-data decisions, decision by decision: document number protection (visitors.md open question 5), `delete_after`/anonymization trigger (open question 6), phone/vehicle-plate retention (open question 7); grace period length and cross-module data at purge (activation.md open questions 1-2, permanent-contractors.md open question 6); personal data in `audit_log` (core.md open question 1, activation.md open question 3, access-model.md open question 5, permanent-contractors.md open question 2). Part 1 done 2026-10-01, session 16: visitors.md open questions 5-7 (commit 81e07e5). Part 2 done 2026-10-02, session 17: personal data in `audit_log` (docs/schema/core.md), grace period and cross-module data at purge (docs/schema/activation.md) (commit 89a5c4e).
- [ ] NDA/induction text and version storage (compliance.md open question 4, hse.md open question 7). Moved out 2026-10-03: not needed for the first migration; re-planned before the Compliance/HSE migration (see Planned sprints).
- [x] IDEA-016: `client-admins` create visits at any site of their client (access-model.md open question 3). Done 2026-10-03, session 19: office-zone pre-registration at any site, edit and cancel of own visits (docs/modules/visitors.md, docs/schema/visitors.md); client-admin scope in RLS (docs/schema/core.md) (commit 3fc8efe)
- [x] Module settings storage: where client settings with per-site overrides live (automatic check-out time, working hours, host-approval waiting period, number retention, retention R), before the first migration (docs/schema/visitors.md open question 1). Done 2026-10-03, session 18: typed settings tables per module and platform constants (docs/schema/core.md), Visitors and HSE settings (docs/schema/visitors.md, docs/modules/hse.md) (commit 12a8d10)

Retro:
- Worked: decision by decision, one table per message (session 18: five decisions in about 2.5 hours of owner time); the numbered extract written to a file and rebuilt with a per-file sha256 check every session; the core and Visitors schema done in five days, well inside the two-week limit.
- Worked: fail-closed gates caught `sed -i` rewriting SPRINTS.md as LF and blocked the commit; repaired with `git checkout` and one Edit.
- Change: every repo edit, the commit hash included, goes through the Edit tool, never `sed -i`; a Linux dry-run does not reproduce Git Bash.
- Change: check the task named in a session's opening message against the hand-off's next steps before writing any prompt; in session 19 an extract was first prepared for the wrong task, and the owner caught it.
- Change: the sprint goal mixed the schema the first migration needs with the schema of optional modules; the slice-by-slice strategy (Planned sprints) separates them, and the NDA/induction task moved out.

### Sprint 3, Build

Goal: build and test the first slice (core, activation, Visitors settings, Visitors) as migrations on the local Supabase stack, with pgTAP RLS tests and a dev seed, and push each unit to `atrium-dev`.
Started: 2026-10-06
Planned: session 20, 2026-10-04 to 2026-10-06 (commit 38b9591)

Build rules (owner decisions 2026-10-04 to 2026-10-06, session 20; `CLAUDE.md` carries them as working rules and points here as the source):
- Migrations: Supabase CLI with the local Docker stack. `supabase db reset` and `supabase test db` run locally; `supabase db push` then applies the migration to `atrium-dev`. The CLI is installed globally at a pinned version until the Next.js scaffold, then moved to a devDependency. The owner runs `supabase login` and `supabase link` in his own terminal; no access token or database password passes through Claude Code or the chat. A push runs only after a passing local reset and test run, a migration committed and pushed to Git, and an owner-approved `supabase db push --dry-run`; it is followed by `supabase migration list`. Every table enables RLS and sets its grants explicitly in its own migration; the `ensure_rls` event trigger on `atrium-dev` is a safety net, not a dependency. After each push a read-only query confirms that no table in `public` has RLS disabled. Fallback if Docker does not run: push directly, with tests in transactions that end in ROLLBACK.
- RLS tests: pgTAP through `supabase test db`, in `supabase/tests/database/`, one file per migration unit (`0010_core_foundation.test.sql` to `0070_jobs.test.sql`) plus `0000_invariants.test.sql`, which checks every table in `public` from the catalog: RLS enabled, a fixed `search_path` on every `SECURITY DEFINER` function, no grant to `anon`; no `SECURITY DEFINER` function in `public`, and neither `PUBLIC` nor `anon` can execute a function in `private` (added 2026-10-13, Sprint 3, unit 1); `anon`, `authenticated` and `service_role` have no TRUNCATE, REFERENCES, TRIGGER or MAINTAIN on a table and no privilege on a sequence in `public`, so that a table without its revoke fails locally as it does on `atrium-dev` (added 2026-10-14, Sprint 3, unit 3; replaces IDEA-028); neither `PUBLIC` nor `anon` can execute a function in `public` (added 2026-10-20, Sprint 3, unit 4). Test accounts are created inside the tests with fixed UUIDs and disappear at rollback, through own helpers in a `tests` schema (`tests.create_user`, `tests.authenticate_as`, `tests.clear_auth`), no external package. The helpers live in `supabase/tests/database/_tests_helpers.psql`, which `supabase test db` does not run (it runs `.sql` and `.pg` files) and which each test file includes with `\ir` right after `begin`, so they disappear at rollback and never reach a migration or `atrium-dev` (decided 2026-10-14, Sprint 3, unit 2). Actors in every unit: a platform admin without a support session, with an active one and with an expired one; a client-admin; a client-admin who is also a member of one site; a site-responsible, a host and an hse account; the reception and security accounts; a user of another client; a member of another site of the same client. A passing `supabase test db` gates the commit of a migration and its push; a migration without its test file is not committed. Application tests (Vitest) come with the Next.js scaffold.
- Dev seed: reference data (the module registry, later the feature registry) lives in migrations and reaches every environment. Dev data lives only in `supabase/seed.sql`, is never pushed (no `--include-seed`) and no test depends on it. Content: client A with two sites (`Europe/Brussels`, `Europe/Bucharest`) and client B with one site; one account per test actor, with fixed UUIDs and `.test` emails; one local-only password, noted in a comment in the file; a local platform admin; Visitors catalogs and visits in several states (future, ongoing, multi-day, cancelled), added with the Visitors units. The seed disables no trigger and does not use `session_replication_role`. No real personal data, ever. Nothing is seeded on `atrium-dev`: the owner adds his own platform admin there with direct SQL; client data on `atrium-dev` is created through the application once it exists.
- Migration order: seven units, one migration each, created with `supabase migration new`: 1 `core_foundation`, 2 `core_identity`, 3 `activation`, 4 `visitor_settings`, 5 `visitors_people`, 6 `visitors_visits`, 7 `jobs` (content in the tasks below). One unit is one commit (migration, its test file and the seed increment) and is pushed to `atrium-dev` after the unit, not at the end of the slice.
- Changes during the build, in three classes. Class 1, an implementation detail the docs do not fix and that changes no behavior, access or data (index, constraint and internal function names, column order, performance indexes): Claude Code decides and notes it in the migration comment; the docs do not change. Class 2, a deviation from a Decided item or a gap that affects behavior, access or data, including a Proposed item or an open question a unit depends on: the work stops for an owner decision in chat; then the doc and the migration change in the same commit, the doc first, and the Decided line gets "(changed YYYY-MM-DD, Sprint 3, unit N)". Class 3, a new idea: BACKLOG.md, TODO / Ideas, status proposed, not built. Each unit starts by listing its class 2 items and deciding them before any SQL. A migration pushed to `atrium-dev` is never edited; a fix is a new migration.
- Line endings (BACKLOG.md, IDEA-009, approved 2026-10-06): a `.gitattributes` with `* text=auto eol=lf` and explicit `binary` for `*.png`, `*.jpg`, `*.ico`, `*.woff2` and `*.pdf`, as task 1, before `supabase init`. The `eol` attribute overrides `core.autocrlf` for text files; the global Git configuration stays unchanged. After task 1 the working copies of SPRINTS.md and BACKLOG.md are LF: check `git ls-files --eol` before any expectation about line endings.

- [x] 1. `.gitattributes` (IDEA-009), dry-run first on a test repo with CRLF working copies and `core.autocrlf=true`. Expected: `git add --renormalize .` stages nothing; the six CRLF working copies (BACKLOG.md, README.md, SPRINTS.md, docs/access-model.md, docs/modules/permanent-contractors.md, docs/modules/visitors.md) are rewritten as LF from a clean HEAD without content changes; `git ls-files --eol` shows `i/lf w/lf attr/text=auto eol=lf` for every text file. Done 2026-10-06, session 21: `.gitattributes` added; the six working copies were deleted and checked out again from the index, because `git checkout --` alone does not rewrite a working copy that Git considers unchanged (commit 3c1be33).
- [x] 2. Install the `supabase` skill (BACKLOG.md, Backlog 1) and add `CLAUDE.md` with the build rules above (Backlog 2, first part). Done 2026-10-12, session 22: the four files of the `supabase` skill copied byte for byte from the archive (supabase/agent-skills commit `8331f91`); `CLAUDE.md` carries the working rules and the build rules in short form and overrides the skill's migration workflow and MCP setup; `.claude/settings.json` sets empty commit and PR attribution and turns auto memory off, and the `.env` deny rules were tested again after the change (commits 1be6951, 6b85ae7).
- [x] 3. Tooling, no migration: check that Docker Desktop runs; install the Supabase CLI at a pinned version; `supabase init`, `supabase start`; the owner runs `supabase login` and `supabase link` to `atrium-dev` (Backlog 2, second part). Done 2026-10-12, session 23: Docker Desktop 29.3.1 (WSL2); Supabase CLI 2.120.0 installed from the release zip, checked against the release `checksums.txt`, and called by its full path instead of PATH; `supabase init` with local analytics off, because on Windows it needs the Docker daemon exposed on `tcp://localhost:2375`; `supabase start` brought up the local stack; the owner logged in with a scoped access token and linked `atrium-dev` (commit 74e8720).
- [x] 4. Unit 1 `core_foundation`: no extension (each comes with the unit that first uses it: `pg_cron` in unit 7, `pgtap` only inside the test files; decided 2026-10-13), the schema `private`, the platform constants, `audit_log` (append-only: privileges revoked and a blocking trigger), the generic audit trigger with its allowlist in `TG_ARGV`, the ownership immutability trigger; tests `0000_invariants` and `0010`. Done 2026-10-13, sessions 24 and 25: `supabase db reset` and `supabase test db` passed on the local stack (2 files, 36 tests); after an owner-approved dry run, `supabase db push` applied `20261013181908_core_foundation.sql` to `atrium-dev` through the session pooler with the database password (BACKLOG.md, Technical notes, Supabase CLI and local stack); `supabase migration list` shows the version local and remote, and the read-only query found one table in `public`, `audit_log`, with RLS enabled (commits 3fee245, 8d945d9).
- [x] 5. Unit 2 `core_identity`: `clients`, `sites` (time zone validation), `users`, `platform_admins` (exclusivity trigger), `site_members`, `site_shared_accounts`, `support_access_sessions`, the RLS helpers (`is_platform_admin`, `is_client_admin`, `current_client_id`, `current_site_id`, `has_support_access`) and the policies. The schema for the `SECURITY DEFINER` functions was decided in unit 1 (`private`, docs/schema/core.md, Function placement). Class 2 decided 2026-10-14: the `tests` helpers live in `supabase/tests/database/_tests_helpers.psql` (build rules, RLS tests); a support session lasts at most 4 hours; read access, write path, columns and ON DELETE rules of the identity tables (docs/schema/core.md, Platform support access and Identity tables). Done 2026-10-14, sessions 26 and 27: `supabase db reset` and `supabase test db` passed on the local stack (3 files, 98 tests); after an owner-approved dry run, `supabase db push` applied `20261014054315_core_identity.sql` to `atrium-dev` through the session pooler with the database password; `supabase migration list` shows both versions local and remote; the read-only queries found the eight tables in `public` with RLS enabled and the same effective privileges of `anon`, `authenticated` and `service_role` on `public` and `private` as on the local stack, except the platform function `rls_auto_enable`; the 42501 fact was checked from the catalog (BACKLOG.md, Technical notes, Infrastructure) (commits 5e82af9, 0f4e60e).
- [x] 6. Unit 3 `activation`: `modules` with the seven codes, `features` (empty), `client_modules` (mandatory-module trigger), `feature_activations` (`toggle_level` trigger), `is_module_active`, `module_purge_deadline`; no purge function and no purge job (Planned sprints). Class 2 decided 2026-10-14: no write path from the API to `client_modules` and `feature_activations` (BACKLOG.md, open question 10), with triggers that set the activation timestamps to server time; the generic audit trigger records activations and toggles, the registries are not audited; read access to the registries and the activation tables; English module labels; `feature_activations.id` as primary key; IDEA-028 rejected, replaced by a seventh invariant in `0000_invariants`. Done 2026-10-15, sessions 28 and 29: `supabase db reset` and `supabase test db` passed on the local stack (4 files, 161 tests); after an owner-approved dry run, `supabase db push` applied `20261015055951_activation.sql` to `atrium-dev` through the session pooler with the database password; `supabase migration list` shows the three versions local and remote; the read-only queries found the twelve tables in `public` with RLS enabled and the same effective privileges of `anon`, `authenticated` and `service_role` on `public` and `private` as on the local stack, except the platform function `rls_auto_enable`, so the seventh invariant also holds on `atrium-dev` (commit a45bc4a).
- [ ] 7. Unit 4 `visitor_settings`: `visitor_client_settings`, `visitor_site_settings`, the trigger on `clients`, the shorten-only retention trigger, `visitor_site_effective_settings`. Class 2 decided 2026-10-20: the policies of Visitors do not call `is_module_active` and it gets no grant (Visitors is mandatory); `visitor_site_effective_settings` is an RPC in `public`, `SECURITY INVOKER`, executable only by `authenticated`; read access to the settings tables; the shorten-only trigger checks a retention on insert and when it changes; `visitor_client_settings.client_id` with ON DELETE CASCADE; an eighth invariant in `0000_invariants` (docs/schema/core.md, Function placement and Module settings; docs/schema/visitors.md).
- [ ] 8. Unit 5 `visitors_people`: `visit_types`, `host_refusal_reasons`, `visitors`, `visitor_identity_documents`.
- [ ] 9. Unit 6 `visitors_visits`: `visits` (host-on-site trigger, IDEA-016 policies), `visit_participants`, `visit_arrivals`, `participant_refusals`, `participant_access_tokens`, the `last_activity_at` triggers. Class 2 before any SQL: the two Proposed items of docs/schema/visitors.md (`checkout_method` values; no RLS policy on `participant_access_tokens`).
- [ ] 10. Unit 7 `jobs`: pg_cron jobs for audit log retention, Visitors retention and anonymization (without `visitor_hse_records`, Planned sprints) and the automatic check-out.
