# ATRIUM: Documentation

Status: draft
Last updated: 2026-09-20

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
| docs/access-model.md | Groups, assignment rules, group by module matrix | not created yet (Sprint 1) |
| docs/adr/ | One architecture decision record per file, numbered 0001, 0002, ... | not created yet |
| docs/data/schema.md | Approved schema, before any SQL | not created yet |

Related files at the repo root: BACKLOG.md (backlog, ideas, open questions, technical notes) and SPRINTS.md (sprints and sprint log).
