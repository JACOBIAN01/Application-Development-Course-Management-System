# AD Portal — Build Phases

This document tracks the phased implementation plan for the AD Portal. Each phase
delivers one clearly-scoped outcome and is reviewed before the next phase begins.

Status legend: `Not Started` | `In Progress` | `Done`

---

## Phase 1 — Repo Scaffolding
**Status:** Done

Set up `client/` (React + Tailwind) and `server/` (Express) directories, base
`package.json` files with real dependencies, `.env.example`, corrected
`.gitignore`, and a bare "hello world" server + React app running side by side.
No business logic .

## Phase 2 — Database Schemas
**Status:** Done

Mongoose models for `User`, `Project`, `Commit`, `Settings` with the constraints
from `.claude/rules/database.md` (4 project slots/student, one problem statement
per project, commit SHA uniqueness). Connection setup only — no routes yet.

## Phase 3 — Authentication
**Status:** Done

User identity: login, session/token issuance, password handling. Backend only.
No role logic yet — just establishing who the request is from.

## Phase 4 — Authorization Middleware
**Status:** Done

Role-based (student/teacher/admin) and ownership-based access control, applied
as reusable middleware. No feature routes yet — just the enforcement layer.

## Phase 5 — Project Core (Backend)
**Status:** Done

The 4-slot project model: CRUD/read endpoints, status derivation (Not Started →
Problem Selected → Repository Submitted → In Progress → Completed).

## Phase 6 — Login + Dashboard Shell (Frontend)
**Status:** Done

Login UI, authenticated routing, student dashboard shell showing the four
projects and their statuses. Wires up Phases 3–5 visually.

## Phase 7 — Problem Statements (Google Sheets)
**Status:** Done

Backend service to fetch problem statements from Google Sheets, endpoint to
select one per project (backend-enforced), frontend selection UI.

## Phase 8 — GitHub Repository Submission
**Status:** Done

Repo URL validation, storage, submission endpoint, frontend submission form
and display.

## Phase 9 — GitHub Commit Synchronization
**Status:** Done

Sync service: fetch commits, dedupe by SHA, store only new ones, track
`lastSyncedAt`. Idempotent, safe to re-run. Uses a default sync frequency until
Phase 14 wires up admin configuration.

## Phase 10 — Official Timeline
**Status:** Done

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

## Phase 17 — Aggregated Analytics Dashboard for Admin
**Status:** Not Started (documented ahead of time; do not build until reached)

An admin-facing analytics view, aggregated across all students and
projects, showing week-over-week development activity to help evaluate
student learning — distinct from Phase 10's per-project timeline, which
is scoped to one project at a time.

For each week, the dashboard should show:

- Unique students who committed that week
- Total commits that week
- Students who did **not** commit that week (relative to the full active
  student roster)
- Week-over-week comparison of student activity
- Students who committed more or fewer times than the previous week
- Any other meaningful outcomes for evaluating student learning
  (e.g. commit streaks, inactive-student alerts, cohort-wide trend lines)
  — to be scoped further when this phase is actually built.

**Forward-compatibility requirement:** while building Phase 10, the
underlying week-bucketing logic must be extracted into a reusable
utility rather than inlined into the per-project timeline service, so
this phase can reuse it for a global (cross-student) aggregation later
without reworking Phase 10. Phase 10's per-project timeline buckets
weeks relative to that project's first commit; Phase 17 will need the
same commits grouped on a *shared* time axis across every student, so
it calls the same utility with a different reference point rather than
duplicating the bucketing math. No new data model is anticipated —
`Commit` already carries `student` directly (not only via `project`),
which is what makes a global per-student, per-week aggregation possible
without restructuring existing collections.

## Phase 18 — Secure Password Reset
**Status:** Not Started

Replaces the interim `POST /api/auth/reset-password` endpoint (email +
new password, no identity verification — added as a knowingly insecure
stopgap at the user's explicit request, ahead of this phase) with a
real, identity-verified flow: an emailed reset link carrying a
short-lived signed token, consumed once to set a new password. Requires
choosing and configuring an email-sending service (SMTP credentials or
a transactional email API) — a new external dependency this app
doesn't currently have.

Until this phase lands, anyone who knows a student's email address can
reset that account's password. This is a known, accepted risk for now,
not an oversight.