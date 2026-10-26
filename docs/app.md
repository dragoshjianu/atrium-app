# App: Next.js scaffold

Status: draft
Last updated: 2026-10-26

Decisions for the Next.js app, from its scaffold on (SPRINTS.md, Sprint 4 task 2). The database stays the enforcement: the app reads and writes with the user's JWT, and RLS decides. Schema decisions live in docs/schema/.

## Purpose

Records how the app is built and run: toolchain and versions, structure, sign-in and session, how the app reads the actor, types, tests, the Data API check and the interface language.

## Decided

Class 2 items of Sprint 4 task 2, decided 2026-10-25 (session 43, owner: "aprob tot", then "aprob toate recomandarile"):

- A0: the database operations of the first flows (lookup-or-create, autofill by exact email, document match, search by hash) and the path for email links without a signed-in account are not part of the scaffold. They are Sprint 4 task 3, decided with the flow.
- A1: `create-next-app` 16.4.3 refuses the repo (it lists `.env.example`, BACKLOG.md, CLAUDE.md, README.md, SPRINTS.md and `supabase/` as files that could conflict). The scaffold is generated and tested in the Claude workspace and copied into the repo as verified files, with sha256 gates.
- A2: Node 24.x (LTS) and npm. `package.json` sets `engines.node` to `24.x`.
- A3: exact versions, no `^` or `~`; `package-lock.json` is committed and installs use `npm ci`. next 16.4.3, react and react-dom 19.3.0, typescript 5.9.3, eslint 9.39.5, eslint-config-next 16.4.3, tailwindcss and `@tailwindcss/turbopack` 4.3.3, `@types/node` 24.19.2, `@types/react` and `@types/react-dom` 19.3.0. An upgrade (TypeScript 7, ESLint 10) is its own task.
- A4: `src/` with the import alias `@/*`; ESLint; App Router; Turbopack; no React Compiler and no Cache Components for now; `agentRules: false` in `next.config.ts`, and CLAUDE.md points to the docs that ship with Next.js in `node_modules/next/dist/docs/`; the template's demo assets are removed. Fonts through `@fontsource-variable` (Space Grotesk for headings, DM Sans for text).
- A5: the Supabase CLI is the devDependency `supabase@2.120.0`. It is called by the full path of its Windows binary, `node_modules/@supabase/cli-windows-x64/bin/supabase.exe`, with a sha256 gate, never through `npx` or the JavaScript launcher (CLAUDE.md, Supabase CLI).
- A6: `.gitignore` and `.env.example` stay as they are. `SUPABASE_SECRET_KEY` is added only when server code needs it.
- B1a: sign-in with email and password through a Server Action (`signInWithPassword`); sign-out by POST from a form. No sign-up page and no password reset page; reset comes with account management (BACKLOG.md, open question 10).
- B1b: public sign-up is off and passwords need at least 12 characters: `supabase/config.toml` (`[auth] enable_signup = false`, `minimum_password_length = 12`) for the local stack, and the same settings on `atrium-dev` in the dashboard.
- B1c: `src/proxy.ts` only refreshes the session (`getClaims()`) and redirects; the protected layout checks `getClaims()` again; RLS is the enforcement. The server never uses `getSession()` for identity.
- B1d: the actor is read from its own rows under RLS in `platform_admins`, `users`, `site_members` and `site_shared_accounts`, with no database change.
- B1e: routes `/sign-in`, the protected `/` (shows the actor) and the dev-only `/dev/probe`. Layout: `src/app/(auth)/sign-in/`, `src/app/(app)/`, `src/lib/supabase/{client,server,proxy}.ts`, `src/proxy.ts`. Group areas come with the flows.
- B2: the asymmetric JWT signing key is already current on `atrium-dev` (ECC P-256), so nothing is migrated (BACKLOG.md, IDEA-003). The local stack keeps its symmetric secret.
- B3: `supabase gen types typescript --local --schema public` writes `src/lib/supabase/database.types.ts`, which is committed and regenerated in every migration commit (one unit = migration, test, seed, types).
- C1: Vitest 5.0.5, environment `node`, for pure TypeScript only (actor resolution, redirect rules). The gates of a task are `npm run lint`, `npm run build` and `npm test`. Playwright comes with the first flow.
- C2: `/dev/probe` (`notFound()` in production) runs with the signed-in user's JWT: `clients` returns the rows RLS lets the caller see; `participant_access_tokens` returns 42501 for every caller; without a session `clients` returns 42501. The HTTP status is shown. It runs locally with the seed accounts (platform admin e001, client-admin A e011, reception A1 e024, host B1 e042), then once on `atrium-dev` with the owner's platform admin. The results go to BACKLOG.md, Technical notes.
- C3: next-intl 4.14.9, no locale prefix in URLs, `en` as the default and only catalog; every interface text goes through the catalog. The rest is open (BACKLOG.md, open question 8).

Decided 2026-10-25 (session 44, owner approval of the recommendations P1 to P5):

- P1: exact versions of the dependencies A3 does not list: `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.118.0, `@fontsource-variable/space-grotesk` 5.3.0, `@fontsource-variable/dm-sans` 5.3.0.
- P2 (changed 2026-10-25, Sprint 4, task 2): shadcn/ui is not in the scaffold. It was approved for the scaffold, then moved by the owner the same day, because its CLI (4.22.1) builds `init` and `add` on the server at ui.shadcn.com, which the Claude workspace cannot reach. It is initialized in its own commit before task 3. Until then `src/app/globals.css` holds the brand tokens under the variable names shadcn/ui uses (`--background`, `--foreground`, `--primary`, `--ring`, ...), so its init maps onto them. Initialized 2026-10-26 (session 46, D1 to D5 below).
- P3: this document, docs/app.md.
- P4: `.npmrc` sets `engine-strict=true`: `npm ci` refuses a Node version outside `engines.node`.
- P5: `database.types.ts` is generated twice: in the Claude workspace by the Linux binary of the same CLI against the unit 1 to 6 schema, and on the owner's machine by the devDependency with `--local`; the scaffold commit requires both files to be byte for byte equal.

Decided 2026-10-25 (session 45, owner approval of the recommendations: "Env de proces", "Bloc remote CLI"):

- Local values for the dev server: for C2 on the local stack, the two public values come from `supabase status -o env` and go only to the environment of the `npm run dev` process started by the owner's block; `.env.local` keeps the `atrium-dev` values and no other `.env` file is written. Class 1, after a workspace test: the values go to the child process, not to the PowerShell window (BACKLOG.md, Technical notes).
- The owner's `platform_admins` row on `atrium-dev` is added by a remote block through the CLI (`db query --db-url`, the database password in a hidden prompt), as docs/schema/core.md allows (direct SQL): a count query first, the insert only for a single auth user without a `users` row, then a read-back query.

Decided 2026-10-26 (session 46, owner approval of the recommendations D1 to D4, then D5: "aprob"):

- D1 (was open question 3): the shadcn CLI runs on the owner's machine, for `init` and for every later `add`. The Claude workspace cannot reach ui.shadcn.com, and the CLI 4.22.1 builds both on the server (`/init?...` and `/r/styles/<base>-<style>/<name>.json`, files generated at deploy and not in the shadcn repository), so its `REGISTRY_URL` override has nothing local to point at. Two steps: the CLI runs without a commit, with lint, build and test as gates; the diff is extracted and reviewed in the workspace; a separate task commits it with sha256 gates.
- D2: Base UI (`@base-ui/react`) is the component library (`--base base`), the shadcn/ui default since July 2026.
- D3: the init preset is passed as a URL, with no questions: style `nova`, base color `neutral`, theme `violet`, Lucide icons, `dm-sans` with `space-grotesk` for headings, radius, menu color and menu accent at their defaults, no RTL.
- D4: after the init A4 stands: fonts through `@fontsource-variable` (the init's `next/font/google` change to `src/app/layout.tsx` is reverted); the brand values in `:root` win over the theme values; the tokens the init added (card, popover, secondary, accent, chart, sidebar) keep its values as working values; its `.dark` block stays unused while the dark theme is open (open question 3).
- D5: `shadcn` is a devDependency. The app uses it only for `@import "shadcn/tailwind.css"`, read at build time; as a dependency it put the CLI's own packages in the production graph.

## Implementation notes (class 1)

Details that change no behavior, access or data, decided during the build:

- `create-next-app` 16.4.3 runs with `--ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --disable-git --no-agent-feedback --no-react-compiler --no-cache-components --no-agents-md --yes`. With `--yes` and without `--no-cache-components` it turns Cache Components on (`cacheComponents: true`, `partialPrefetching: true` in `next.config.ts`).
- `.npmrc` also sets `save-exact=true`, so a later `npm install <pkg>` records an exact version (A3).
- npm 11.19.1 blocks the install scripts of dependencies unless `package.json` lists them in `allowScripts`. Three dependencies have one: `unrs-resolver` (through `eslint-config-next`), `@parcel/watcher` and `@swc/core` (through `next-intl`). All three are recorded as denied; their native binaries come from the optional platform packages in the lockfile, and lint, build and test pass without the scripts.
- The lockfile holds the Windows optional packages the owner's machine needs, among them `@next/swc-win32-x64-msvc`, `@tailwindcss/oxide-win32-x64-msvc`, `lightningcss-win32-x64-msvc`, `@img/sharp-win32-x64`, `@swc/core-win32-x64-msvc`, `@parcel/watcher-win32-x64`, `@unrs/resolver-binding-win32-x64-msvc` and `@supabase/cli-windows-x64`.
- `database.types.ts` is the raw output of the CLI: never edited and never formatted (the CLI notes that its output is unformatted). It keeps the trailing whitespace of that output, so the whitespace check of a commit (`git diff --cached --check`) skips this file.
- The catalog is `src/messages/en.json`, loaded by `src/i18n/request.ts`; `src/global.d.ts` types the message keys, so a missing key fails the type check.
- The Vitest config is `vitest.config.mts` (ES module).
- `src/lib/auth/redirect.ts` holds the redirect rules as a pure function: without a session every path except `/sign-in` goes to `/sign-in`; with a session `/sign-in` goes to `/`. `/dev/probe` opens without a session outside production, for the anonymous case of C2; in production the page is `notFound()`. There is no return URL after sign-in: it always lands on `/`.
- `src/lib/auth/actor.ts` resolves the actor as a pure function. A combination the schema refuses (a platform admin with a `users` row, an individual account on two sites or with a shared-account row, a shared account without exactly one site) gives an "unresolved" actor with its reason, never a guess.
- Sign-in errors show one generic message for wrong credentials (`?error=failed`), so the page never tells whether an email has an account, and one for empty fields (`?error=missing`).
- The proxy matcher skips `_next/static`, `_next/image`, `favicon.ico` and image and font files.
- Brand tokens: Obsidian `#1C1C2E` is the text color, Violet `#7C3AED` the primary and focus color, on a white background; the muted, border and destructive values are working values. Light theme only.
- shadcn/ui init (session 46): `npx --yes shadcn@4.22.1 init --preset <URL> --base base --no-rtl --no-pointer -y` with its input from `/dev/null`. With a preset URL and no `--template` it asks no question and adds no component; it writes `components.json` (style `base-nova`), `src/lib/utils.ts`, `src/app/globals.css`, `src/app/layout.tsx` and the dependencies, with exact versions: `@base-ui/react` 1.9.0, `class-variance-authority` 0.7.1, `cn` 0.5.0, `lucide-react` 1.61.0, `tw-animate-css` 1.4.0 and `shadcn` 4.22.1 (moved to devDependencies, D5). The CLI adds `track=1` to the URL.
- `src/lib/utils.ts` re-exports `cn` from the package `cn` (shadcn's, 0.x, no dependencies), which replaces clsx and tailwind-merge; components import it from `@/lib/utils` only.
- The init overwrote the eleven brand values in `:root` and set `--font-sans` and `--font-heading` to the variables of `next/font`; both were restored (D4). Its `---break---` comments and the declarations it repeated in `@layer base` stay as written.

## Proposed (unconfirmed)

None.

## Open questions

1. The supported interface languages, the locale per user and per visitor, and the languages of the GDPR notice at the gate (BACKLOG.md, open question 8; docs/modules/visitors.md, open question 10).
2. Password reset and account management (BACKLOG.md, open question 10).
3. A return URL after sign-in, and a dark theme.

## Links

- SPRINTS.md, Sprint 4 task 2 (class 2 list and its decisions).
- BACKLOG.md, Technical notes (CLI, environment variables, Claude Code, the Data API check results).
- docs/schema/core.md (identity tables the actor is read from).
