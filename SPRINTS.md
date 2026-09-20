# ATRIUM: Sprints

Last updated: 2026-09-20

Conventions:
- A sprint has a goal, a start date and tasks with a status. It closes when the goal is met, or after at most 2 weeks, after which it is re-planned.
- Each closed sprint gets a short retro (what worked, what to change).
- Done tasks carry the commit hash as evidence.
- A sprint is not a project phase. Phases are not defined yet.

## Current sprint: Sprint 0, Setup

Goal: infrastructure and hand-off, without application code.
Started: 2026-09-19

- [x] Create the Claude project with the context file as instructions
- [x] Create the local folder and the private GitHub repo with the initial commit (`c64d6a6`)
- [x] Install 19 verified Claude Code skills in `.claude/skills/` (`3a3724e`)
- [x] Add `.gitignore` (`2c80746`)
- [x] Create the Supabase project `atrium-dev` (eu-central-1); configure Data API, automatic RLS and API keys; disable legacy keys (no commit, dashboard work; verified by connection test, 2026-09-20)
- [x] Add `.env.example` (`f27d52b`); `.env.local` created locally and not committed
- [x] Deny Claude Code reading `.env` files (`e632f6c`)
- [x] Create `BACKLOG.md` and `SPRINTS.md` (`f3b358a`)
- [ ] Update the Claude project instructions (paths and identifiers are no longer "to be defined")
- [x] Create the `docs/` skeleton (`docs/README.md`, `docs/modules/_template.md`), in English (commit hash to be added at the next update)

## Planned sprints

- Sprint 1, Modules and access model. Goal: module map, the Visitors module sheet, the access model (groups by modules matrix) and answers to open questions 1 to 6. Tasks: to be defined at sprint planning.
- Sprint 2 and later: TBD (schema, implementation). Defined after Sprint 1.

## Sprint log

No closed sprints yet.
