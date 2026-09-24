# ATRIUM: Sprints

Last updated: 2026-09-24

Conventions:
- A sprint has a goal, a start date and tasks with a status. It closes when the goal is met, or after at most 2 weeks, after which it is re-planned.
- Each closed sprint gets a short retro (what worked, what to change).
- Done tasks carry the commit hash as evidence.
- A sprint is not a project phase. Phases are not defined yet.

## Current sprint

None. Sprint 1 is closed (see the Sprint log). Sprint 2 is planned next.

## Planned sprints

- Sprint 2 and later: TBD (schema, implementation). Defined after Sprint 1.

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
