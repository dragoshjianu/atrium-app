# ATRIUM: instructions for Claude Code

ATRIUM is a B2B visitor and contractor management platform (Next.js, TypeScript, Supabase). This file holds the working rules for every Claude Code session in this repo. The owner plans the work in a separate chat and sends task files; Claude Code carries them out.

## Precedence and sources

- This file and the build rules in SPRINTS.md take precedence over the skills in `.claude/skills/`. Skills are reference material, not project rules.
- A task file from the owner may state an explicit exception to a rule here. The exception applies to that task only.
- Source of the build rules: SPRINTS.md, Sprint 3, "Build rules". This file carries them in short form; on any conflict SPRINTS.md wins.
- State and decisions live in the repo: SPRINTS.md (sprints and tasks), BACKLOG.md (backlog, ideas, technical notes) and docs/ (modules and schema). Read them instead of relying on memory.

## Scope

- Do exactly the steps of the task file or prompt, in order. No extra files, refactors, installs or commands.
- If a step fails or its output differs from the expected value, stop, show the raw output and wait. Do not repair, retry or try another route.
- If a command is denied or blocked, do not reword it and do not reach the same result another way. Report it; the owner decides.

## Editing files

- Change an existing file only with the Edit tool, commit hashes included.
- Create a file with the Write tool only when the task names it as new. This includes the empty file that `supabase migration new` creates: fill it once with Write, then change it only with Edit.
- Never modify a repo file with `sed -i`, `awk -i inplace`, shell redirection (`>`, `>>`), `tee`, `Set-Content`, `Add-Content` or `Out-File`.
- Exception, only when a task says so: third-party files (skills) are copied byte for byte from their archive and checked against the sha256 values in the task. They are never retyped.
- Repo files are in English. Line endings are LF (`.gitattributes`: `* text=auto eol=lf`). Run `git ls-files --eol` before any expectation about line endings. Do not change the Git configuration (`core.autocrlf` stays as it is).

## Git

- Commit only when the task says so, with exactly the message it gives.
- No trailer of any kind in a commit message: no `Co-Authored-By`, no `Claude-Session`, no "Generated with" line. The subject line only.
- Never force-push, never amend or rebase a pushed commit, never skip hooks with `--no-verify`.
- Gates are chained with `&&` before `git commit` and `git push` and fail closed: a failing gate stops the chain and nothing after it runs.

## Output and secrets

- Show command output raw and unchanged. A summary is not evidence and never replaces the raw output.
- Never put a key, token or password in a file, a prompt or the output.
- Do not read `.env` or `.env.*` files; only `.env.example` may be read (`.claude/settings.json` denies the rest).
- Do not read `supabase/.temp/start-secrets`, which `supabase start` writes for the local stack (`.claude/settings.json` denies `supabase/.temp/start-secrets*`).
- Do not write to the Claude Code memory directory (`~/.claude/projects/<project>/memory/`); auto memory is off in `.claude/settings.json`. Project knowledge goes into the repo through a task.
- Read-only extracts that copy repo files or repo state outside the repo are run by the owner in his own terminal, not by Claude Code.

## Documents

- Documents separate Decided, Proposed (unconfirmed) and Open questions. Nothing moves to Decided without the owner's approval in chat.
- New ideas go to BACKLOG.md, TODO / Ideas, with status proposed. Only the owner promotes them. Rejected ideas stay listed.
- Pricing is deferred: do not propose tiers, prices or plan limits.

## Supabase CLI

- Supabase CLI 2.120.0 is the devDependency `supabase@2.120.0` (exact, `package-lock.json`); its Windows binary `node_modules/@supabase/cli-windows-x64/bin/supabase.exe` is not on PATH. Call it from the Bash tool (Git Bash) at the repo root, never from PowerShell, by that path, quoted, with agent detection off and stdin closed: `"node_modules/@supabase/cli-windows-x64/bin/supabase.exe" --agent no <command> < /dev/null`. Before its first call in a task, check the binary: `sha256sum < "node_modules/@supabase/cli-windows-x64/bin/supabase.exe" | cut -c1-64` prints `1cbedd6e494581a1c1d90113660113a06798d9967d19c857127b66b8a428e836` (BACKLOG.md, Technical notes); on any other value, stop. In this file, SPRINTS.md, docs/ and the skills, `supabase <command>` means this call.
- `--agent no` keeps the plain text output the owner sees in his terminal; with agent detection on, `migration new` prints JSON instead. `< /dev/null` because `migration new` copies stdin into the new file and waits while stdin stays open.
- Never call `supabase` without the path, and never through `npx`, `npm exec`, `pnpm dlx`, `bunx`, an npm script or the JavaScript launcher `node_modules/supabase/dist/supabase.js`: they may run another version. A CLI upgrade is a new exact version in `package.json` and a new sha256 here, changed by a task.
- Claude Code runs only `--version`, `migration new`, `db reset` (local only), `test db` and `gen types typescript --local --schema public`. Its output goes to a file outside the repo, and the task copies it to `src/lib/supabase/database.types.ts` with `cp` after a gate, never by a shell redirection into the repo. All other commands, including `start`, `stop`, `status`, `login`, `link`, `db push` and `migration list`, are run by the owner in his own terminal. `supabase start` prints the local stack keys.

## Next.js app

- Next.js 16 (App Router, `src/`, Turbopack), TypeScript, Tailwind CSS 4, ESLint and Vitest; the decisions are in docs/app.md. Before relying on memory for a Next.js API, read the docs that ship with the installed version in `node_modules/next/dist/docs/` (Next.js 16 renamed `middleware.ts` to `proxy.ts`).
- Node 24.x and npm, exact versions, `package-lock.json` committed; `.npmrc` sets `engine-strict` and `save-exact`. Claude Code runs only `npm ci`, `npm run lint`, `npm run build` and `npm test`, with `NEXT_TELEMETRY_DISABLED=1`. A dependency change (`npm install`, `npm update`, `npm uninstall`, `npm install-scripts`) is its own task; never `npx` or `npm exec`. The owner runs the dev server (`npm run dev`) in his own terminal.
- Playwright 1.64.1 (docs/app.md, L10, L11, M2): the specs in `e2e/` run with `npm run e2e` against the local stack, a gate after lint, build and test. The owner runs it in his own terminal: his block puts the values of `supabase status -o env` only into the environment of a child process, which runs `npm run build` and `npm run e2e`; Claude Code does not run it and never sees those values. The browser is installed by path, `node node_modules/@playwright/test/cli.js install chromium`, never through `npx`; it downloads Chromium from the Playwright CDN.
- On the server, identity comes from `supabase.auth.getClaims()`, never from `getSession()`. `src/proxy.ts` only refreshes the session and redirects; RLS in the database is the enforcement.
- Every interface text goes through the next-intl catalog `src/messages/en.json`. `src/lib/supabase/database.types.ts` is generated by `supabase gen types` and never edited by hand.

## Build rules, short form (source: SPRINTS.md, Sprint 3)

Migrations
- Supabase CLI with the local Docker stack. The CLI is installed globally at a pinned version until the Next.js scaffold, then moved to a devDependency. If Docker does not run, stop and report; SPRINTS.md describes the fallback.
- Seven units, in order, one migration each, created with `supabase migration new` and written by hand: `core_foundation`, `core_identity`, `activation`, `visitor_settings`, `visitors_people`, `visitors_visits`, `jobs`. Unit 8 `identity_writes` (Sprint 4, task 3) was built before unit 7 (docs/app.md E6, E15). Unit 9 `activation_writes` (Sprint 5, task 4) too (docs/schema/activation.md, V3). Unit 10 `visit_writes` (Sprint 6, task 2) too (docs/app.md F7). Unit 11 `arrival_writes` (Sprint 6, task 3) too (docs/app.md J14). Unit 12 `walk_in_writes` (Sprint 7, task 1) too (docs/app.md AA13).
- One unit is one commit: the migration, its test file and the seed increment. A migration without its test file is not committed.
- Every table enables RLS and sets its grants explicitly in its own migration. The `ensure_rls` event trigger on `atrium-dev` is a safety net, not a dependency.
- A migration pushed to `atrium-dev` is never edited; a fix is a new migration.

Remote project `atrium-dev`
- The owner runs `supabase login` and `supabase link` in his own terminal. No access token or database password passes through Claude Code.
- `supabase db push` runs only when the task says so, after a passing local `supabase db reset` and `supabase test db`, the migration committed and pushed to Git, and an owner-approved `supabase db push --dry-run`. Then `supabase migration list`, then a read-only query that confirms no table in `public` has RLS disabled. Before the dry run the owner checks in the dashboard that `atrium-dev` is active, not paused (rule of 2026-11-09, session 65; BACKLOG.md, Technical notes).
- `supabase db reset` is local only, never with `--linked` or `--db-url`. Never `--include-seed`.

Tests
- pgTAP through `supabase test db`, in `supabase/tests/database/`: `0000_invariants.test.sql` (every table in `public`: RLS enabled, a fixed `search_path` on every `SECURITY DEFINER` function, no grant to `anon`; no `SECURITY DEFINER` function in `public`; no `EXECUTE` for `PUBLIC` or `anon` in `private`; no TRUNCATE, REFERENCES, TRIGGER or MAINTAIN for the API roles on a table and no privilege on a sequence in `public`) and one file per unit, `0010_core_foundation.test.sql` to `0070_jobs.test.sql`, `0080_identity_writes.test.sql`, `0090_activation_writes.test.sql`, `0100_visit_writes.test.sql`, `0110_arrival_writes.test.sql` and `0120_walk_in_writes.test.sql`.
- Test accounts are created inside the tests with fixed UUIDs, through own helpers in a `tests` schema (`tests.create_user`, `tests.authenticate_as`, `tests.clear_auth`); no external package. They live in `supabase/tests/database/_tests_helpers.psql` (not a test file: `.psql` is not run), included with `\ir _tests_helpers.psql` right after `begin` in every test file that needs them; never in a migration. The list of actors is in SPRINTS.md.
- A passing `supabase test db` gates the commit of a migration and its push.

Seed
- Reference data lives in migrations. Dev data lives only in `supabase/seed.sql`, is never pushed and no test depends on it. No real personal data, ever. The seed disables no trigger and does not use `session_replication_role`.

Changes during the build
- Class 1, an implementation detail the docs do not fix and that changes no behavior, access or data: decide it and note it in the migration comment.
- Class 2, a deviation from a Decided item, or a gap, Proposed item or open question that affects behavior, access or data: stop and ask the owner. After the decision, the doc and the migration change in the same commit, the doc first, and the Decided line gets "(changed YYYY-MM-DD, Sprint S, unit N)", S being the sprint that builds the unit.
- Class 3, a new idea: BACKLOG.md, TODO / Ideas, status proposed. It is not built.
- Each unit starts by listing its class 2 items; they are decided before any SQL.

## Overrides of the `supabase` skill

- The skill's "Option B" workflow does not apply: do not iterate schema changes with `supabase db query` or MCP `execute_sql`, do not generate migrations with `supabase db pull`, never use `apply_migration`. Migrations are written by hand, as above.
- The Supabase MCP server is not used in this project: do not create `.mcp.json`, do not connect it, ignore the skill's MCP fallbacks.
- Do not open issues or pull requests on external repositories, including the skill's feedback flow, and do not post project details to external services.
- The skill's security checklist and its advice to check the current Supabase documentation do apply.
