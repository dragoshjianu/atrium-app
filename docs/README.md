# ATRIUM: Documentation

Status: draft
Last updated: 2026-10-25

This folder holds the design documentation. The repo is the source of truth. The Claude project keeps only a short hand-off summary.

## Conventions

- Language: English, for prose and identifiers.
- Every document starts with a status header (`Status: draft` or `Status: approved`) and a `Last updated: YYYY-MM-DD` line.
- Every document separates three kinds of content: Decided, Proposed (unconfirmed) and Open questions. A proposal moves to Decided only when the owner approves it in a message.
- Architecture decisions are recorded as ADRs, one per file.

## Index

| Path | Content | State |
|---|---|---|
| docs/modules/_template.md | Template for a module sheet | draft |
| docs/access-model.md | Groups, assignment rules, core vs. modules, groups x modules matrix | draft |
| docs/module-map.md | Synthesis of the module sheets: core, modules and dependencies | draft |
| docs/modules/ | One sheet per module: visitors, permanent-contractors, workforce, hse, security-management, compliance, emergency-response | draft |
| docs/adr/ | One architecture decision record per file, numbered 0001, 0002, ... | not created yet |
| docs/schema/ | Approved schema per area, before any SQL: core.md (platform core), activation.md (module and feature activation), visitors.md (Visitors module); one file per area follows | draft |
| docs/app.md | The Next.js app: toolchain and versions, structure, sign-in and session, the actor, types, tests, the Data API check, the interface language | draft |

Related files at the repo root: BACKLOG.md (backlog, ideas, open questions, technical notes) and SPRINTS.md (sprints and sprint log).
