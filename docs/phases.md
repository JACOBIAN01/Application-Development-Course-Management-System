# AD Portal — Build Phases

This document tracks the phased implementation plan for the AD Portal. Each phase
delivers one clearly-scoped outcome and is reviewed before the next phase begins.

Status legend: `Not Started` | `In Progress` | `Done`

---

## Phase 1 — Repo Scaffolding
**Status:** In Progress

Set up `client/` (React + Tailwind) and `server/` (Express) directories, base
`package.json` files with real dependencies, `.env.example`, corrected
`.gitignore`, and a bare "hello world" server + React app running side by side.
No business logic.

## Phase 2 — Database Schemas
**Status:** Not Started

Mongoose models for `User`, `Project`, `Commit`, `Settings` with the constraints
from `.claude/rules/database.md` (4 project slots/student, one problem statement
per project, commit SHA uniqueness). Connection setup only — no routes yet.

## Phase 3 — Authentication
**Status:** Not Started

User identity: login, session/token issuance, password handling. Backend only.
No role logic yet — just establishing who the request is from.

## Phase 4 — Authorization Middleware
**Status:** Not Started

Role-based (student/teacher/admin) and ownership-based access control, applied
as reusable middleware. No feature routes yet — just the enforcement layer.

## Phase 5 — Project Core (Backend)
**Status:** Not Started

The 4-slot project model: CRUD/read endpoints, status derivation (Not Started →
Problem Selected → Repository Submitted → In Progress → Completed).

## Phase 6 — Login + Dashboard Shell (Frontend)
**Status:** Not Started

Login UI, authenticated routing, student dashboard shell showing the four
projects and their statuses. Wires up Phases 3–5 visually.

## Phase 7 — Problem Statements (Google Sheets)
**Status:** Not Started

Backend service to fetch problem statements from Google Sheets, endpoint to
select one per project (backend-enforced), frontend selection UI.

## Phase 8 — GitHub Repository Submission
**Status:** Not Started

Repo URL validation, storage, submission endpoint, frontend submission form
and display.

## Phase 9 — GitHub Commit Synchronization
**Status:** Not Started

Sync service: fetch commits, dedupe by SHA, store only new ones, track
`lastSyncedAt`. Idempotent, safe to re-run. Uses a default sync frequency until
Phase 14 wires up admin configuration.

## Phase 10 — Official Timeline
**Status:** Not Started

Derive and display the immutable project timeline from captured commits —
backend aggregation + frontend timeline view.

## Phase 11 — Commit & Code Change Detail Views
**Status:** Not Started

Per-commit detail: message, author, date, files changed, additions/deletions,
GitHub link, relevant code snippet.

## Phase 12 — Viva Marks (Google Sheets)
**Status:** Not Started

Retrieval endpoint for viva marks, "Not Evaluated" fallback, display on project
dashboard. Read-only for students.

## Phase 13 — Teacher Views
**Status:** Not Started

Read-only teacher-facing views: student → project → problem statement → repo →
timeline → commits → code changes.

## Phase 14 — Admin Views & Sync Configuration
**Status:** Not Started

Admin oversight (students/projects/repos/commits/timelines/progress) plus the
sync-frequency configuration UI/endpoint that Phase 9 depends on.

## Phase 15 — Polish Pass
**Status:** Not Started

Cross-cutting audit: loading/empty/error states, responsive behavior, UI/UX
consistency against `.claude/rules/ui-ux.md` and `.claude/rules/frontend.md`.

## Phase 16 — Documentation Backfill
**Status:** Not Started

Fill in `docs/architecture.md`, `docs/api.md`, `docs/data-model.md`,
`docs/integrations.md` to reflect what was actually built.
