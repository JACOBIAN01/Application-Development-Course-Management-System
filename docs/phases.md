# ADCMS — Build Phases

This document tracks the phased implementation plan for ADCMS. Each phase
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
**Status:** Done

Per-commit detail: message, author, date, files changed, additions/deletions,
GitHub link, relevant code snippet.

## Phase 12 — Viva Marks (Google Sheets)
**Status:** Done

Retrieval endpoint for viva marks, "Not Evaluated" fallback, display on project
dashboard. Read-only for students.

## Phase 13 — Teacher Views
**Status:** Done

Read-only teacher-facing views: student → project → problem statement → repo →
timeline → commits → code changes.

## Phase 14 — Admin Views & Sync Configuration
**Status:** Done

Admin oversight (students/projects/repos/commits/timelines/progress) plus the
sync-frequency configuration UI/endpoint that Phase 9 depends on.

## Phase 15 — Polish Pass
**Status:** Done

Cross-cutting audit: loading/empty/error states, responsive behavior, UI/UX
consistency against `.claude/rules/ui-ux.md` and `.claude/rules/frontend.md`.

## Phase 16 — Documentation Backfill
**Status:** Done

Fill in `docs/architecture.md`, `docs/api.md`, `docs/data-model.md`,
`docs/integrations.md` to reflect what was actually built.

## Phase 17 — Aggregated Analytics Dashboard for Admin
**Status:** Done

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
**Status:** Abandoned — superseded by Phase 26

Originally built as an emailed-reset-link flow: `POST
/api/auth/forgot-password` signed a short-lived JWT and emailed a link
via Resend; `POST /api/auth/reset-password` consumed it. Fully
implemented and verified to build cleanly, then abandoned before
deployment once it became clear Resend can only deliver to arbitrary
recipients (i.e. actual students, not just the account owner's own
inbox) from a **verified custom domain**, and this project has no
domain to verify. The user chose not to buy one just for this and
instead directed a simpler approach — see Phase 26.

All of that work was reverted: `emailService.js`,
`ForgotPasswordPage.jsx`, the old `ResetPasswordPage.jsx` (token-based),
the `forgot-password`/`reset-password` auth routes and their
controller/service functions, and the `RESEND_API_KEY`/
`RESEND_FROM_EMAIL` env vars are all gone again. This entry is kept
(rather than deleted) as a record of why the emailed-link approach
isn't what shipped, in case it's revisited later with a real domain
available.

## Phase 19 — Dashboard UI Fixes, One-Time Edits, Repo Verification, Project Renames
**Status:** Done

A batch of fixes and small feature additions to the student dashboard,
requested directly against a live screenshot. Phase 18 is intentionally
skipped for now (still pending, tracked above) — this phase was opened
out of numeric order at the user's explicit request. Split into
subphases below purely for readability — all delivered together as one
phase.

### Phase 19a — Card & Status Badge Polish
**Status:** Done

1. **Status badge overflow bug** — `StatusBadge` ("REPOSITORY SUBMITTED")
   visually overflows the card's border. Fix: `ProjectCard`'s title/badge
   row becomes `flex-wrap` with `min-w-0`/`flex-1` on the title and
   `shrink-0` on the badge, so long status text wraps or drops to its own
   line instead of overflowing. Also fixed by stacking the cards (below)
   giving them more width, but the row itself must be robust regardless
   of width.
2. **"Submit Repository" doesn't read as a button** — restyle it as a
   real secondary button (bordered, padded) to match the "Select Problem
   Statement" primary button, rather than plain muted text.
3. **Stack the 4 project cards** one per row (full-width) instead of a
   4-column grid, on both the student dashboard and the teacher/admin
   read-only project view (same shared `ProjectCard`, kept consistent).
4. **Clarify "Not yet synchronized"** — add a short inline explanation
   next to it (e.g. "Synced automatically by the platform on the
   configured schedule — no action needed") on both the dashboard cards
   and the project detail page. No manual "sync now" trigger is added —
   synchronization stays scheduler-driven and admin-frequency-controlled,
   consistent with `.claude/rules/integration.md`'s guidance against
   letting students bypass the configured sync cadence. (For reference,
   here's how it actually works today: an hourly scheduler checks every
   project with a submitted repository and syncs it once its last sync is
   older than the admin-configured frequency — once/twice/three-times per
   week; there is currently no student- or teacher-triggered manual sync.)

### Phase 19b — One-Time Change Limit for Problem Statement & Repository
**Status:** Done

Confirmed by the user, correcting the original draft of this plan.
`Project.problemStatement.changedAt` and `Project.repository.changedAt`
are added (`Date | null`). First selection/submission is unrestricted
(unchanged). If a value is already set, a further change is allowed
only once (`changedAt` is still null) — the second attempt after that
is rejected (409). On a problem-statement change, the previously chosen
sheet row is released back to "Not Chosen" (best-effort mirror write,
same pattern as the existing markChosen) before the new one is claimed.

On a **repository change**, per the user's explicit instruction: all
previously captured `Commit` documents for this project are
**permanently deleted**, and
`lastSyncedAt`/`lastSyncStatus`/`lastSyncError` are reset so the new
repository is synced fresh from full history. This is a deliberate,
user-directed exception to the normal "captured commits are immutable
historical evidence, never deleted" rule elsewhere in this codebase —
done "with caution": the deletion and the repository-field update
happen together in a single MongoDB transaction (so a failure can't
leave commits deleted without the repository actually having changed),
and the deleted count is logged server-side. The frontend must clearly
warn the student, before they confirm, that changing their repository
permanently deletes all commit history for that project and can only
be done once. The dashboard shows a "Change" action next to an
already-set problem statement/repository, but only while that
project's one allowed change hasn't been used yet.

**Judgment call, open to correction:** interpreted as one change per
project (not one change total across all 4 projects), and old commits
are kept rather than isolated/hidden after a repository change.

### Phase 19c — Project Type Renames
**Status:** Done

`Minor Project 1/2/3` → `Terminal Application` / `Desktop Application` /
`Mobile Application` (`Major Project` unchanged). This changes a stored
enum value (`server/src/constants/index.js`), so:

- A one-off migration renames the 4 existing real `Project` documents
  currently using the old names (verified via a live query — exactly
  one document per old type name exists today).
- Card ordering currently relies on the old names sorting alphabetically
  into the right order by coincidence
  (`Project.find(...).sort({ type: 1 })` in `projectService.js`); the
  new names don't sort correctly alphabetically, so this becomes an
  explicit sort by each type's position in `PROJECT_TYPES` instead.

### Phase 19d — Repository Verification Flow
**Status:** Done

1. **Repository submission checklist** — `RepositoryModal` gets two
   required checkboxes ("This GitHub repository is public" and consent
   to the platform accessing its commit history/details) before the
   repository can be verified or submitted.
2. **Verify-before-submit** — a new "Check Repository" step/button
   (shown after both checkboxes are ticked) calls a new endpoint,
   `POST /api/projects/:projectId/repository/verify` (owner-only, same
   auth as submission), which parses and verifies the URL against
   GitHub **without saving anything**, returning basic repo info and
   whether it's public. "Submit Repository" stays disabled until
   verification succeeds for the *current* URL value; editing the URL
   after a successful check invalidates it and requires re-checking.
   The real submit endpoint still independently re-verifies
   server-side regardless (defense in depth, unchanged from current
   behavior).

### Phase 19e — Student Profile Card on Project Detail
**Status:** Done

`GET /api/projects/:projectId` additionally returns the owning
student's `{ id, name, email, urn }` alongside the project (populated
from `project.student`), and `ProjectDetailPage` renders it as a card
at the top, above Problem Statement. This is the same page reached by
a student viewing their own project and by a teacher/admin drilling
into a student's project, so it always shows the *project owner's*
profile, not the viewer's.

---

A tenth item requested in this same batch — email-domain-based role
assignment — was flagged as a privilege-escalation risk and never
built; see "Email-Domain-Based Role Assignment" under Build Next below.

## Phase 20 — Conditional URN Requirement at Registration
**Status:** Done

URN Number is no longer mandatory for every registrant. It is required
only when the email ends in `@adypu.edu.in`; for every other email
domain it's optional. Enforced in two places:

- Backend (`authController.register`, `authService.registerStudent`):
  the mandatory-URN check is now conditional on the email domain, and
  the duplicate-account check was changed to only include `urn` in its
  `$or` query when a URN was actually provided — omitting a bare
  `urn: undefined` matters here, since that clause would otherwise match
  every account (including other URN-less ones), incorrectly rejecting
  valid registrations as duplicates. Verified live: two consecutive
  non-adypu.edu.in registrations with no URN both succeeded without a
  false 409.
- Frontend (`RegisterPage`): the URN field is no longer marked HTML
  `required`; on submit, if the typed email ends in `@adypu.edu.in` and
  URN is empty, a modal (not inline text, per explicit request) blocks
  submission until it's filled in. The backend still enforces the same
  rule independently regardless of what the frontend does.

## Phase 21 — Role Badge, Manual Sync, Analytics Filters/Charts, Timeline Scroll
**Status:** Done

Four requests batched together:

1. **Role badge next to name/email.** `AppHeader` (shown on every
   authenticated page) shows the current user's `{name} · {email}` —
   adds a small colored role tag next to it (student/teacher/admin),
   reusing the existing small-tag visual pattern from `StatusBadge` via
   a new dedicated `RoleBadge` component (kept separate since it's a
   different value domain, not project status).
2. **Sync Settings: manual "Sync Now" + current status.** Adds a
   `lastSweep` snapshot to the `Settings` singleton
   (`ranAt`/`projectsChecked`/`synced`/`failed`/`forced`), updated every
   time `runSyncSweep` runs — whether from the hourly automatic
   scheduler or a new admin-only `POST /api/settings/sync-now`.
   **Interpretation:** "Sync Now" forces an immediate sync of every
   project with a submitted repository, ignoring the configured
   due-time check — the automatic hourly scheduler is unaffected and
   still only syncs what's actually due under the admin-configured
   frequency (once/twice/three-times per week). `SettingsPage` shows the
   current frequency as a status line plus the last sweep's outcome
   (when it ran, how many projects were checked/synced/failed).
3. **Analytics dashboard: week filter + switchable chart + zero-commit
   students visualized.** Adds a week selector (All Weeks / a specific
   week) to `AdminAnalyticsPage` so a specific week can be jumped to
   instead of scrolling. The "Commit Activity Trend" section gets a
   Bar/Line toggle (plain SVG line chart added alongside the existing
   CSS bar chart — no new charting dependency). **Interpretation:**
   "student with no commits also need graph with number" is read as:
   each week's card gets a new per-student bar list covering the
   *entire* roster (not just students who committed), sorted by commit
   count, so a 0-commit student gets a visible bar and an explicit "0"
   rather than only appearing in a plain name list — this replaces the
   old text-only "Did Not Commit" list. Built entirely from data the API
   already returns (`studentsCommitted` + `studentsNotCommitted`), no
   backend change needed for this part.
4. **Official Timeline: fixed height, internal scroll, week filter.**
   `Timeline.jsx` (used on `ProjectDetailPage`) currently renders every
   week stacked with no height cap, so the page grows unbounded as
   commits accumulate. Fix: wrap the week list in a fixed-height,
   `overflow-y-auto` container, and add the same kind of week-number
   filter as item 3 so a specific week can be checked directly instead
   of scrolling through all of them.

## Phase 22 — Externally-Triggered Sync (Replaces In-Process Scheduler)
**Status:** Done

Prompted by a deployment discussion: the plan is to host the backend on
Render's **free tier**, which spins the service down after 15 minutes of
no incoming HTTP traffic and only wakes it on the next request. The old
`setInterval`-based scheduler (Phase 9) lived inside that same process, so
it would silently stop firing whenever the service was asleep — reliable
only by coincidence, if a student happened to visit often enough to keep
it awake.

**Trigger mechanism went through two iterations:**
1. GitHub Actions scheduled workflows were considered first and initially
   rejected (best-effort timing, auto-disabled after 60 days of repo
   inactivity), in favor of Render's own Cron Jobs — reliably scheduled,
   same hosting provider as the web service.
2. While actually setting up the Render Cron Job, it turned out Render
   Cron Jobs have **no free tier at all** — every instance size is billed
   per minute run, unlike the web service's free tier. The actual cost for
   this workload is negligible (a few seconds, a few times a week), but it
   still requires billing info on file with Render. Given that, **GitHub
   Actions was chosen instead** — genuinely free for this workload (well
   under the free private-repo minutes allowance), no card required. The
   two downsides from step 1 don't meaningfully apply here: timing
   imprecision doesn't matter for a once/twice/three-times-a-week cadence,
   and the 60-day-inactivity auto-disable isn't a real risk for a repo with
   this much ongoing commit activity.

**What changed:**
- New `POST /api/internal/sync-sweep` (`server/src/routes/internalRoutes.js`,
  `server/src/controllers/internalController.js`) — calls the same
  `runSyncSweep()` (`force: false`, respects the configured `syncFrequency`)
  used everywhere else. Called on a schedule by
  `.github/workflows/sync-sweep.yml` (a GitHub Actions workflow running a
  `curl` command; also manually triggerable from the Actions tab via
  `workflow_dispatch`, for testing).
- New `requireSyncSecret` middleware
  (`server/src/middleware/requireSyncSecret.js`) protects it — there's no
  logged-in user in a server-to-server call, so it checks a shared secret
  (`X-Sync-Secret` header vs. `SYNC_TRIGGER_SECRET` env var, timing-safe
  comparison) instead of the usual JWT cookie. **Fails closed:** if
  `SYNC_TRIGGER_SECRET` isn't configured, every request is rejected (503)
  rather than the endpoint running unprotected — verified directly against
  the middleware. The same secret value must be set both in the Render web
  service's environment variables (so the server can validate it) and as
  a GitHub Actions repository secret of the same name (so the workflow can
  send it) — two separate places holding the same value, neither of which
  is this repo.
- The in-process scheduler is removed entirely: `startSyncScheduler()` and
  its `setInterval`/`CHECK_INTERVAL_MS` are gone from
  `syncScheduler.js`/`server.js`. `runSyncSweep()` itself is unchanged and
  still shared by two callers: the new external-trigger endpoint
  (`force: false`) and the admin's manual "Sync Now" from Phase 21
  (`force: true`) — verified both still work correctly and independently
  after the removal.
- `docs/architecture.md` and `docs/integrations.md` updated to describe
  the GitHub-Actions-triggered model instead of the old hourly in-process
  timer.

**`render.yaml`** (repo root) declares the backend web service as a Render
Blueprint — root directory, build/start command, env var names — so it
doesn't have to be re-entered by hand. It originally also declared a
Render Cron Job, removed once GitHub Actions was chosen instead (see
above); a comment in the file points to
`.github/workflows/sync-sweep.yml`. Every actual secret value
(`MONGODB_URI`, `JWT_SECRET`, `GITHUB_TOKEN`, the Google Sheets
credentials, `SYNC_TRIGGER_SECRET`) is marked `sync: false` and must still
be entered directly in Render's dashboard — never committed to the repo.
In practice the web service was created manually rather than via this
Blueprint's import flow, so this file currently documents the intended
config rather than having been used to produce it.

## Phase 23 — Dedicated Marks Portal (Google Sheets Roster)
**Status:** Done

A new, dedicated per-student marks page covering only the **project
marks** quarter of the Evaluation Components breakdown (Major Project
15, Terminal/Desktop/Mobile 5 each = 15 → 30 marks total tracked here).
Viva marks (20) stay exclusively on the existing dedicated Viva Marks
sheet from Phase 12 (`VivaMarksCard`, unchanged) — **confirmed by the
user**: columns L/M (originally VIVA 1/VIVA 2) are dropped from this new
sheet and are not read by this app at all. Exams (70 marks: Mid Sem 20,
End Sem 50) have no data source anywhere in this app and stay out of
scope. Split into subphases below purely for readability — all
delivered together as one phase.

### Phase 23a — Marks Portal Sheet & Backend
**Status:** Done

**New external data source:** a Google Sheet the user provided
(`GOOGLE_SHEETS_MARKS_PORTAL_ID`, a new env var — distinct from the
existing `GOOGLE_SHEETS_PROBLEM_STATEMENTS_ID` and
`GOOGLE_SHEETS_VIVA_MARKS_ID`), one row per student, confirmed against a
live screenshot of the actual sheet:

```text
A: URN   B: NAME   C: EMAIL
D: Major Project Repo   E: Terminla Project Repo   F: Desktop Project Repo   G: Mobile Project Repo
H: Major Project 1 (marks)   I: Terminal Project (marks)   J: Desktop Project (marks)   K: Mobile Application Project (marks)
L: (unused)   M: (unused)   N: TOTAL MARKS
```

Read by fixed column index (`COLUMN = { URN: 0, NAME: 1, ... }`), same
pattern as `problemStatementService.js`/`vivaService.js` — the sheet's
actual header text (including its "Terminla"/"Major Project 1"
inconsistencies) doesn't matter to the code either way; L/M are simply
never read.
**Requires the user to share this new spreadsheet with the existing
service account** (`GOOGLE_SHEETS_CLIENT_EMAIL`) as an Editor, the same
one-time step done for the other two sheets — nothing works until that's
done.

**New writes, both best-effort (never fail the real request) and
self-healing (upsert, not blind append/update):**

1. **On registration** (`authService.registerStudent`) — if the new
   account is a student **and has a URN** (per Phase 20, URN is only
   guaranteed for `@adypu.edu.in` emails; a URN-less student has no key
   to write a row against, so simply gets no row here — same reasoning
   as the existing Viva Marks sheet), a new row is appended with
   URN/Name/Email filled in and every repo/marks column left blank, only
   if a row for that URN doesn't already exist.
2. **On repository submission** (`projectService.submitRepository`,
   both the first-time and the Phase-19 one-time-change path) — the
   matching repo-link column (by project type) is updated with the
   canonical repo URL, in the row matching the student's URN. If no row
   exists yet (their registration-time write failed, or they registered
   before this phase existed — true for every real account today), one
   is created first (same upsert as #1) rather than silently failing to
   record the link at all.

**New read** for the marks display: a `getMarksForUrn(urn)`-style
lookup returning `{ majorProject, terminalProject, desktopProject,
mobileProject, total }`, each `null` (→ "Not Evaluated" in the UI, same
convention as the existing Viva Marks card) if blank or unparseable.
`TOTAL MARKS` is read verbatim from column N, not recomputed from the
other columns — trusting the sheet as the authoritative record,
consistent with how viva marks already work.

**New endpoint:** `GET /api/marks/me`, `requireAuth` + `requireRole(STUDENT)`,
returns the authenticated student's own row only — never accepts a
client-supplied URN or student ID.

### Phase 23b — Marks Portal Page & Verification
**Status:** Done

**New page:** `MarksPortalPage` at `/marks`, linked from the student
dashboard header, showing the breakdown above as a simple table (not a
chart — this is exact evaluation data, not something that benefits from
visualization).

**Accepted as proposed (not raised as objections, so building as
described above, not as open questions):**

- Teacher/admin read-only visibility into this same breakdown is out of
  scope for this phase — not requested.
- No one-off backfill script for the one existing real account — the
  self-healing upsert on repository submission covers it the next time
  they touch their repository; not retroactively creating a row just
  because they already registered.

**Verified live end-to-end** against the real sheet (after the user
shared it with the service account as Editor): registration correctly
appends a URN/name/email row; first-time and one-time-change repository
submissions correctly update the matching repo-link column; the
self-healing upsert correctly recreates a deleted row rather than
silently failing; `GET /api/marks/me` correctly returns parsed numbers
for graded columns and `null` (→ "Not Evaluated") for ungraded ones, with
`total` read verbatim. **Found and fixed one real bug along the way:**
the first attempt used a 14-column-wide append range, which caused
`values.append` to misplace the URN into the TOTAL MARKS column instead
of the URN column — root-caused live and fixed by narrowing the append
range to match the actual values being written (see
`docs/integrations.md` for the detail). All test accounts, projects, and
sheet rows were cleaned up after verification; the one real student
account was not touched.

### Phase 23c — Follow-up: Dashboard Card Removal & Table Layout Revert
**Status:** Done

Requested immediately after Phase 23b, two rounds:

1. `VivaMarksCard` removed from the student dashboard entirely (and the
   now-unused component file deleted) — viva marks are shown only on
   `/marks` from here on, alongside project marks, not duplicated on the
   dashboard. First pass restructured `MarksPortalPage` into a profile
   card plus one card per component in a grid; verified live with real
   values from both sheets (14+4+5+3 project marks, 8+9 viva marks →
   43/50 total).
2. **Immediately reverted the card grid back to the original table
   layout** (the user preferred the pre-existing look) while **keeping**
   the new student name/email profile card. The table now covers all 6
   components (4 project marks + Viva 1 + Viva 2) plus a Total row, each
   showing `obtained / max` (or "Not Evaluated"); the Total row uses the
   same client-computed, all-or-nothing sum as before. Re-verified live
   with fresh values (15+5+4+5+10+9 → 48/50) rendered correctly in the
   table. Both rounds' test accounts, projects, and sheet rows were
   cleaned up; pre-existing seed rows in the Viva Marks sheet were left
   untouched throughout.

## Phase 24 — Fix Silent Commit Loss in Incremental Sync
**Status:** Done

Reported by the user comparing GitHub's own commit count (101, later 105
as more were pushed) against what the app had captured for the real
student's Major Project (90) — a real, unexplained gap, not a display
issue.

**Root cause, confirmed by diffing GitHub's full commit list against
what was in MongoDB (not guessed):** `commitSyncService.syncProjectCommits`
passed `project.lastSyncedAt` as GitHub's `since` filter on every
incremental sync. GitHub's `since` matches each commit's own **author
date**, not when it was pushed to the remote. This project's actual
workflow — commit locally, push manually, sometimes with a real delay —
means a commit can be authored well before a sync runs but not pushed
until afterward. When that happens: the sync that ran *before* the push
correctly doesn't see the not-yet-pushed commit (it doesn't exist on
GitHub yet) but still advances `lastSyncedAt` to "now." Once the commit
is later pushed, its author date is now *earlier* than that cursor, so
every future incremental sync's `since` filter excludes it — permanently.
The diff found exactly 11 real commits lost this way, all with author
dates in that exact gap window.

**Fix:** `syncProjectCommits` no longer passes `since` to
`githubService.listCommitsSince` — it always fetches the repository's
complete commit history and relies entirely on the pre-existing
existing-SHA check (`Commit.find({ project, sha: { $in: shas } })`) plus
the DB's compound unique index on `(project, sha)` to determine what's
actually new, both of which were already correct and are unchanged.
`project.lastSyncedAt` is still updated after every sync — it's still
needed for the "is this project due yet" check in `runSyncSweep` and the
"Last synced" UI display — it just never narrows the GitHub fetch again.
This one-line change (drop the third argument) self-heals every project
with this same silent gap on its very next sync; no backfill script was
needed or written.

**Verified live against the real, affected project** (not synthetic
data): before the fix, 90 of 101 GitHub commits were captured, with the
missing 11 identified by SHA and confirmed to sit exactly in an
author-date range between two known sync runs. After the fix, one real
sync run captured all of them (plus 4 more pushed in the meantime,
101→105 on GitHub in the interim) — captured count matched GitHub's live
count exactly (105/105) afterward, confirmed independently through
`projectService.recalculateStatus` (the same code path the API/UI use).
A second immediate re-sync correctly found zero new commits and left the
count unchanged, confirming no duplicates. No test data was created for
this phase — verification ran directly against real, existing data
already in production, since the bug and its fix only make sense to
confirm against a real gap.

## Phase 25 — Minimal Admin Student Management
**Status:** Done

Prompted directly by a real annoyance: a test signup left a project with
a submitted repository that the admin has no way to clean up today
(every write-path in this app is additive/one-time-change, nothing lets
an admin undo one). Three admin-only actions, **hard deletes, no
soft-delete/undo** — deliberately, since the stated use case is cleaning
up test data, not archiving real students. Split into subphases below
purely for readability — all delivered together as one phase.

### Phase 25a — The Three Actions
**Status:** Done

1. **Clear a student's repository** for one project — fully undoes a
   repository submission: `repository` back to `{ url: null, owner: null,
   name: null, submittedAt: null, changedAt: null }` (resetting
   `changedAt` too, so the student gets a genuinely fresh slate — their
   one allowed change is not considered "used" by a submission the admin
   is undoing), deletes that project's captured commits (same principle
   already established for the student's own one-time repository change
   in Phase 19 — this is an admin-triggered version of the same
   operation), resets `lastSyncedAt`/`lastSyncStatus`/`lastSyncError`,
   recalculates status. Best-effort clears that project's repo-link
   column in the Marks Portal sheet (Phase 23) so it doesn't keep
   pointing at a repository the app no longer has on record.
2. **Reset a project** — the above, plus also clears `problemStatement`
   back to null/unset (releasing it back to "Not Chosen" in the Problem
   Statements sheet, Phase 7's `releaseChosen`, if one was selected), and
   resets `status` to `Not Started`. This does **not** delete the
   `Project` document itself — the app's "always exactly 4 slots"
   invariant means a hard-deleted project would just get silently
   recreated blank the next time anyone loads that student's projects
   (`ensureStudentProjects`), so "remove project" is implemented as a
   full in-place reset, not a document delete.
3. **Remove a student** — deletes every `Commit` for their projects, then
   every `Project`, then the `User` document itself. Best-effort:
   releases any problem statements they had selected back to "Not
   Chosen" (per project, same as #2), and clears their roster row in the
   Marks Portal sheet (Phase 23). **Explicitly out of scope:** touching
   the Viva Marks sheet (Phase 12) — a stray leftover row there doesn't
   reference anything in this app's database, is low-visibility, and
   clearing it would be a fourth sheet-write path added for a fairly
   marginal benefit; flagging this rather than silently including or
   excluding it.

### Phase 25b — UI, API & Design Decisions
**Status:** Done

**Where this lives in the UI** — extending existing pages rather than
building new duplicate ones:
- `StudentListPage` (already shared by teacher/admin) gets an admin-only
  "Remove Student" action per row.
- `StudentProjectsPage` (already shared, read-only today) gets
  admin-only "Clear Repository" / "Reset Project" actions per project
  card, alongside the existing read-only display.
- All three require **typed confirmation, not just a click-through**
  (confirmed with the user — the same "type something specific" pattern
  for every destructive action here, scaled to what's being destroyed):
  Clear Repository / Reset Project require typing that project's type
  (e.g. "Major Project") — forces the admin to consciously confirm
  *which* project they're about to wipe; Remove Student requires typing
  the student's email.

**New backend, admin-only (`requireRole(ADMIN)`, not teacher):**
- `POST /api/students/:studentId/projects/:projectId/clear-repository`
- `POST /api/students/:studentId/projects/:projectId/reset`
- `DELETE /api/students/:studentId`

(POST rather than DELETE for the first two, since neither one actually
deletes the addressed resource — the project document stays, just
reset — a DELETE verb there would be misleading.)

**Audit trail:** a server-side console log line per action recording
which admin did what to which student/project (matching this app's
existing logging conventions — sync sweeps, GitHub failures — no new
persisted audit-log collection, since nothing else in this app has one
and building one just for this would be more than "minimal").

**Judgment calls needing explicit confirmation before building:**

1. **Hard delete, not soft delete/deactivation**, for "Remove Student" —
   `.claude/rules/database.md` generally prefers deactivation over
   deletion for anything that might be historical evidence, but the
   stated use case here is specifically test-data cleanup, and a
   reversible "deactivated" student would still show up everywhere
   (student lists, analytics) in a confusing half-real state. Confirm
   this is really wanted as an irreversible hard delete.
2. **Scope of Sheets cleanup** — confirm clearing the Marks Portal
   repo-link cell (action 1), releasing Problem Statement rows (actions
   2 and 3), and clearing the Marks Portal roster row (action 3) are all
   wanted, and that Viva Marks sheet cleanup staying out of scope is
   correct.
3. **Admin-only, not teacher** — confirm teachers should never see these
   destructive controls, only read-only project views as today.

**All three confirmed by the user, plus one addition:** typed
confirmation (not just a click-through modal) requested for **all
three** actions, not only "Remove Student" — Clear Repository and Reset
Project require typing the project's type (e.g. "Major Project") to
confirm, matching the same "type the thing you're about to destroy"
pattern.

### Phase 25c — Verification
**Status:** Done

**Built and verified live** against real test data covering every path:
- `POST .../clear-repository` — confirmed commits actually deleted from
  MongoDB, repository fields fully reset (including `changedAt`), status
  correctly recalculated, and the Marks Portal repo-link cell cleared.
- `POST .../reset` — confirmed on a project with a selected problem
  statement: the sheet row was correctly released back to "Not Chosen"
  and became available again, status forced to `Not Started`.
- `DELETE /api/students/:studentId` — confirmed the user, all 4 projects,
  and all commits were gone from MongoDB afterward, and the Marks Portal
  roster row was blanked (not deleted, avoiding any row-shift risk).
- **Role gating verified**: a teacher account got 403 on all three
  endpoints before any admin-path testing began.
- **UI verified in-browser**: both typed-confirm modals correctly keep
  their confirm button disabled until the exact expected text is
  entered (including a deliberate wrong-text attempt that stayed
  disabled), then complete the action and update the page.

All test accounts, projects, and commits were cleaned up afterward; the
one real student account already in the database was confirmed
untouched throughout (visible, unaffected, in every screenshot).

## Phase 26 — Admin-Initiated Password Reset
**Status:** Done

Replaces the abandoned emailed-reset-link approach (Phase 18) with the
simplest workable fix given no custom domain is available: an admin
generates a brand-new random password for a student and relays it to
them directly (chat, in person, etc.) — no email, no self-service
"forgot password" at all.

- `studentService.resetStudentPassword(studentId, customPassword)` —
  looks up the student (404 if not found or not a student). If
  `customPassword` is given, uses it as-is (already validated by the
  controller); otherwise generates a random 12-character password
  (`crypto.randomBytes` → base64url, Node's built-in `crypto`, no new
  dependency). Either way, hashes it with the same
  `bcryptjs`/`SALT_ROUNDS` pattern used everywhere else, overwrites
  `passwordHash`, and returns the plaintext exactly once. Never logged
  or stored in plaintext — only a log line noting *that* a reset
  happened, not the password itself.
- `POST /api/students/:studentId/reset-password` — admin only (same
  `requireRole(ROLES.ADMIN)` gate as the other Phase 25 destructive
  actions; teachers don't get this). Body: `{ newPassword }`, optional;
  400 if given but under 8 characters. Returns `{ password }`.
- Frontend: `StudentListPage`'s "Reset Password" action, using the same
  `TypedConfirmModal` pattern (type the student's email to confirm)
  established in Phase 25 — this immediately invalidates the student's
  current password, so it deserves the same deliberate confirmation as
  the other destructive actions. `TypedConfirmModal` gained two small,
  backward-compatible additions to support this: an optional `children`
  slot rendered between the warning and the confirm-typing input, and
  an optional `disableConfirm` prop to gate the confirm button on
  something beyond just the typed text matching. Inside that slot,
  admin picks "Generate a random password" (default) or "Set a
  specific password" (reveals a text input, ≥ 8 characters enforced
  client-side via `disableConfirm` and server-side via the 400 above).
  On confirm, a follow-up modal shows the resulting password once with
  a "Copy" button — phrased as "share this, won't be shown again" for
  the generated case, or "updated to the value below" for the
  custom case (still shown/copyable, since the admin may want to paste
  it into a message to the student either way).
- `LoginPage`'s "Forgot password?" link is removed entirely (there is
  no self-service path anymore) and replaced with plain text: "Forgot
  your password? Contact your course administrator."

**Verified live** against the real dev DB with throwaway accounts
(cleaned up afterward, real accounts untouched): a too-short custom
password is rejected with 400; a valid custom password is accepted,
echoed back, and works for login; omitting `newPassword` still falls
back to a random generated password. Client production build (`vite
build`) succeeds with no errors.

## Phase 27 — All-Users Admin View
**Status:** Done

`GET /api/students` only ever returns students (by design — it's also
used by teachers, who shouldn't see admin/teacher accounts). That left
admins with no way to see who the *other* admins/teachers are. Adds a
separate, admin-only view:

- `GET /api/users` (new `userController.js`/`userRoutes.js`) — lists
  every account regardless of role, admin only.
- Frontend: new `UserListPage` (`/admin/users`) — read-only table of
  Name/Email/Role (`RoleBadge`)/URN, following the same page shell as
  `SettingsPage`/`AdminAnalyticsPage`. Linked from `StudentListPage`'s
  header actions as "All Users", alongside the existing Analytics/Sync
  Settings links.
- No destructive actions here (no edit/remove) — this phase is purely
  visibility. Removing an admin/teacher account, if ever needed, is a
  separate decision out of scope for this phase.

**Verified live**: real dev DB, read-only endpoint — confirmed a
non-admin gets 403, and an admin's response includes the real admin
account correctly alongside a throwaway test admin/teacher/student
created for the check, all cleaned up afterward.

## Phase 28 — AI Chat History Link

New per-project field: a link to the student's AI chat history (e.g. a
ChatGPT/Claude share link), alongside the existing `repository` field.

- `Project.aiChatHistoryLink: { url, submittedAt }` — same `{url,
  submittedAt}` shape convention as `repository`, minus `owner`/`name`
  (no parsing) and minus `changedAt` — **unlike** problem statement and
  repository, this field has no one-time-change limit; a student may
  resubmit it anytime.
- `projectService.submitAiChatHistoryLink(project, url)` — validates
  `url` as a generic `http`/`https` URL (`new URL()` + protocol check,
  no domain allowlist, no external verification), saves, and runs
  through `recalculateStatus` purely for response-shape consistency with
  every other project mutator — this field does not feed status
  derivation.
- `POST /api/projects/:projectId/ai-chat-history-link` — same
  `requireProjectOwner` gate as repository submission.
- Frontend: new `AiChatHistoryLinkModal` (a small single-field form, not
  the verify-then-submit flow `RepositoryModal` needs, since there's no
  external API to check against), wired into `DashboardPage` alongside
  `RepositoryModal`. Displayed/editable on `ProjectCard`, read-only on
  `ProjectDetailPage` (editing only happens from the dashboard card).

**Verified via `npm run build`**; no live-browser confirmation was
performed for this phase.

## Phase 29 — Extend Admin Password Reset to Admin/Teacher Accounts

Phase 26 let an admin reset a *student's* password. This phase extends
the same admin-manual-reset pattern to **admin and teacher** accounts —
never the acting admin's own account, and never a student's through this
new path (students keep their Phase 26 endpoint).

- Extracted `server/src/utils/password.js`
  (`generateRandomPassword`/`hashPassword`) out of
  `studentService.resetStudentPassword` — a pure, behavior-preserving
  lift (same random-byte length, same salt rounds) so the new admin/
  teacher flow doesn't duplicate the exact same security-sensitive
  logic. `studentService.js` now imports these instead of redefining
  them.
- New `userService.resetUserPassword(actingAdmin, targetUserId,
  customPassword)` — 400 if `targetUserId` is the acting admin's own id;
  404 if it doesn't resolve to an account with `role: {admin, teacher}`
  (re-scoped server-side the same way `resetStudentPassword` re-scopes
  to `role: student`, so a client can never smuggle a student id through
  this endpoint).
- `POST /api/users/:userId/reset-password` — admin only.
- Frontend: extracted the "type email to confirm → reveal password once"
  UX out of `StudentListPage` into a shared `PasswordResetFlow`
  component (built from the existing `Modal` + `TypedConfirmModal`),
  since `UserListPage` is now a second call site for the exact same
  flow. `StudentListPage` was refactored to consume it (mechanical,
  behavior-preserving). `UserListPage` gained a "Reset Password" action
  per row, shown only for admin/teacher rows that aren't the acting
  admin's own.

**Verified via `npm run build`**; no live-browser confirmation was
performed for this phase.

## Phase 30 — Admin List Pages: Search, Filters & Summary Stats

Batches three related usability fixes to the admin-facing list views —
all were becoming unwieldy as real data volume grew (162+ accounts):

1. **Problem Statement modal** (`ProblemStatementModal`, student-facing)
   — added a serial number (`index + 1`, positional display order — not
   tied to `sheetId`, which is admin-controlled and not guaranteed
   sequential) and a client-side search box filtering by title/
   description. No backend change (the modal already fetches the full
   list in one call).
2. **Students page** (`StudentListPage`) — added a name/email search box
   and a campus filter dropdown (options derived client-side from the
   fetched roster, same pattern as below), widened the page container
   and made the action-cell text `whitespace-nowrap` so "View Projects"
   no longer requires horizontal scrolling.
3. **All Users page** (`UserListPage`) — added the same search-box
   pattern plus **two** filter dropdowns (role, campus); added summary
   stat cards above the table (Total Users, Students, Instructors,
   Admins, and a card per campus) via a new shared
   `client/src/components/StatCard.jsx` (label + value tile, with an
   optional `tone` prop for a colored left-border health signal, reused
   again in Phase 31's Analytics Dashboard); same table-width fix as
   Students.

All filtering/search is client-side against data these pages already
fetch in full — no new backend endpoints or query params.

**Verified via `npm run build`**; no live-browser confirmation was
performed for this phase.

## Phase 31 — Analytics Dashboard Redesign: Tabs, Campus Filter & Project Health

The single-view Analytics page (Phase 17 → Phase 21) is rebuilt into a
4-tab dashboard so a non-technical lead can evaluate course health and
student engagement at a glance, with a global campus filter scoping
every tab.

**Backend:**
- `GET /api/analytics/weekly` widened: every per-student entry across
  `studentsWithNoCommitsEver`/`studentsCommitted`/`studentsNotCommitted`/
  `comparedToPreviousWeek` now carries `campus`; `studentsCommitted`
  entries gained `additions`/`deletions`/`filesChanged`; each week
  gained `totalAdditions`/`totalDeletions`/`totalFilesChanged`; the
  response gained a top-level `roster` (full current student list,
  independent of commit activity — needed for a campus-scoped "Total
  Students" count even when there are zero weeks of data yet). All
  additive — same two queries, just wider `.select()`s and one more
  field threaded through the existing JS-side grouping (no aggregation
  pipeline; this codebase has none, and the collections are small
  enough that plain `find`/`populate` + in-memory grouping stays cheap).
- New `GET /api/analytics/project-health` (`analyticsService.
  getProjectHealth`) — one `Project.find().populate(...)` pass, grouped
  in JS by the owning student's current campus into `overall` +
  `byCampus` buckets: `statusCounts` (all 5 `PROJECT_STATUSES`),
  `repositorySubmittedCount`, `aiChatHistoryLinkSubmittedCount`,
  `syncErrorCount` (+ a flat `syncErrors` list for an actionable UI),
  `problemStatementsClaimed`. Problem-statement claims are grouped by
  the campus **snapshotted at selection time**
  (`problemStatement.campus`), not the student's current campus, for
  consistency with `projectService.getChosenSheetIdsForCampus`. Also
  returns `problemStatementBankSize` — one `problemStatementService.
  readAll()` call, global (not per-campus, since the sheet is one
  shared pool even though claim exclusivity is per-campus); a Sheets
  failure here is caught and reported as `null` rather than failing the
  whole endpoint (error isolation — see `docs/integrations.md`).

**Frontend** (`AdminAnalyticsPage`, full rebuild):
- Extended the page's existing 2-button Bar/Line segmented-control
  pattern into a 4-tab bar: **Overview**, **Commit Activity**,
  **Project Health**, **Students**. First tabbed UI anywhere in this
  app.
- Active tab reflected in the URL (`?tab=`, via `useSearchParams` — this
  app's first use of it) for shareable/bookmarkable links.
- One global campus filter (`<select>`, default "All Campuses") scopes
  every tab — no refetch on change; every number is re-derived
  client-side from the one already-fetched payload (filtering the
  weekly-payload arrays by `campus`, switching between
  `overall`/`byCampus[name]` for project health).
- **Overview**: `StatCard` KPI grid (Total Students, Engaged This Week,
  Never Committed %, Projects Completed %, Repository/AI-chat-link
  submission %, Sync Health, Problem Statements Claimed) + a
  status-distribution bar (plain divs, no new charting dependency,
  reusing `StatusBadge`'s exported `STATUS_STYLES`/`PROJECT_STATUS_ORDER`
  color mapping for consistency).
- **Commit Activity**: existing trend chart/week-filter/`WeekCard` flow
  preserved; `WeekCard` gained Lines Changed/Files Changed stats and a
  Top Contributor line.
- **Project Health** (new): status breakdown, submission-rate cards,
  problem-statement bank size, and a Sync Errors list linking to each
  affected student's projects.
- **Students** (upgraded from a bare "no commits ever" name list): a
  searchable, campus-badged roster table with an engagement label
  (Committed this week / Inactive this week / Never committed, derived
  client-side), linking to each student's projects.

**Verified via `npm run build`.** No live-browser confirmation was
possible during initial development — the user's own dev servers were
already running against real production data (162 real accounts), and
no test admin credentials were available to drive a browser check
safely. The user then exercised the dashboard
themselves against that live instance and reported the fixes captured
in Phase 32 below.

## Phase 32 — Analytics Dashboard Refinements

Follow-up fixes from the user's own live use of the Phase 31 dashboard
(screenshots against the real dev instance), all confined to
`AdminAnalyticsPage`:

- **Tab navigation was polluting browser history.** Each tab click
  called `setSearchParams(...)`, which pushes a new history entry by
  default — so the header's "← Back" button (`navigate(-1)`) had to
  step back through every previously-visited tab before actually
  leaving the page. Fixed by passing `{ replace: true }`, so tab
  switches replace the current history entry instead of stacking one;
  the URL still updates for bookmarking/sharing.
- **Weekly Detail showed every week's card at once**, each with an
  unbounded ~162-student list, forcing a lot of scrolling. Changed to
  show exactly **one** week at a time via the existing week dropdown
  (defaulting to the most recent week; the "All Weeks" option — added
  back in Phase 21 — was removed, since it's what caused the multi-card
  grid). Within that single card: `Top Contributor` and
  `Week-over-Week Activity` promoted above `Commits per Student`; both
  `Week-over-Week Activity` and `Commits per Student` became fixed-
  height (`max-h-64`/`max-h-72`), internally-scrollable panels, and
  `Commits per Student` gained a name-search box. The card also dropped
  its leftover `max-w-2xl` cap (a remnant of the old side-by-side grid)
  to use the full page width.
- **Students tab roster had no height limit either** — same fix
  pattern: the table is now a fixed-height (`max-h-[32rem]`) scrollable
  panel with a sticky `<thead>`, plus a new Engagement filter dropdown
  (All / Committed this week / Inactive this week / Never committed)
  next to the existing name search.

**Verified**: build passes after each change; the user confirmed the
underlying issues (via screenshots against the live dev instance) both
before and after each fix in this phase.

## Phase 33 — Mandatory URN, Self-Service Editing & Missing-URN Warning
**Status:** Done

URN was previously required only for `@adypu.edu.in` registrants (Phase
20) and, once set, was write-once — no route or UI existed to edit it
afterward. Three changes, all reusing the existing "no campus assigned"
warning pattern (Phase 5a/`needsCampusEmail`) rather than inventing a new
one:

- **URN is now mandatory for every student registration**, not just one
  email domain. `authController.register`'s check simplified from a
  separate domain constant (`URN_REQUIRED_EMAIL_DOMAIN` / `isUrnRequired`)
  to just `role === ROLES.STUDENT` — since role itself already
  discriminates instructor registrants (`@newtonschool.co`, no URN
  needed) from everyone else. `RegisterPage` mirrors this client-side the
  same way it always has (a blocking modal on submit, per the existing
  Phase 20 decision to not rely on inline/HTML5 validation), just flipped
  to "required unless the email is the instructor domain."
- **New self-service edit endpoint**, `PUT /api/auth/urn`
  (`authController.updateUrn`), modeled directly on the existing
  `updateEmail`: student-only, validates and trims the URN, does a manual
  duplicate check for a clean 409 (backed by the schema's existing sparse
  unique index as the real concurrency guarantee), then best-effort calls
  `marksPortalService.ensureRosterRow` / `vivaService.ensureRosterRow` so
  a student adding a URN for the first time is immediately matched into
  both Sheets rosters instead of waiting on some unrelated write to touch
  them. Exposed via a new `UrnEditModal` (a near-duplicate of
  `EmailEditModal`) and an "Add URN" / "Edit URN" button on the Profile
  page.
- **Missing-URN warning**, reusing the exact `needsCampusEmail` shape:
  `AppHeader` computes `needsUrn = role === "student" && !urn` and shows
  a second warning banner (same styling, "Add URN" link to `/profile`)
  alongside — not instead of — the existing no-campus banner, since both
  can independently be true. `ProfilePage` gained the matching inline
  warning plus a visible `URN: <value or —>` line, which didn't exist on
  that page before this phase at all.

**Verified**: `npm run build` (client) and a Node `require()` smoke check
(server) both pass. No admin-facing warning was added to the Students/
Users list tables — only the affected student sees this, exactly matching
how the campus-email warning already works.

## Phase 34 — Merged Profile Warning & Problem-Statement Lockout
**Status:** Done

Two follow-ups to Phase 33, both from the user's own review:

- **Stacked warnings merged into one.** `AppHeader`'s two separate
  banners (no-campus, missing-URN) and `ProfilePage`'s two separate
  inline `<p>` warnings each collapsed into a single derived message:
  campus-only text, URN-only text, or a combined sentence when both are
  true. No behavior change when only one is missing — this only removes
  the double-stacking when both apply.
- **Selecting/changing a problem statement is now blocked** for a
  student missing a campus or a URN. This isn't just UX polish — a
  campus-less student's `problemStatement.campus` is stored as `null`,
  and the exclusivity check (`Project.exists({ "problemStatement.sheetId",
  "problemStatement.campus" })`) matches `null` like any other value, so
  every such student was silently being pooled together and competing
  for exclusivity with each other instead of being scoped by campus as
  intended. `projectService.selectProblemStatement` now rejects (400)
  when `!student.campus || !student.urn`, before doing any Sheets lookup
  or exclusivity check. `DashboardPage` computes the same condition from
  `useAuth()` and passes it to `ProjectCard`, which disables both the
  "Select Problem Statement" and "Change" buttons and shows "Resolve the
  warning above before selecting a problem statement." — enforced on the
  backend, not just hidden in the UI, per `.claude/rules/backend.md`.

**Verified**: `npm run build` (client) and a Node `require()` smoke check
(server) both pass.

## Phase 35 — Executable Submission & Per-Project-Type Deadlines
**Status:** Done

Two independent, if related, additions requested together:

- **Executable submission** for Desktop Application (`.dmg`) and Mobile
  Application (`.apk`) projects — additional to, not a replacement for,
  the existing GitHub repository requirement (which continues to be
  evaluated through commit history as before). New
  `Project.executable` subdocument (`filename`, `contentType`, `size`,
  `gridFsId`, `submittedAt`); files are stored in MongoDB via GridFS
  (`server/src/config/gridfs.js`, `server/src/services/fileUploadService.js`)
  rather than local disk, since the deployment target has no persistent
  disk. `multer` (memory storage, 50MB cap — the smallest viable new
  dependency, since Express has no built-in multipart parser) handles the
  upload; the accepted extension is validated server-side against
  `project.type` rather than the reported MIME type, which browsers/OSes
  report inconsistently for these formats. Unlike repository submission,
  resubmission is unlimited — no `changedAt` lock — since a build is a
  single current deliverable to be revised freely, not evaluation
  evidence needing a change-tracking rule. New
  `POST`/`GET /api/projects/:projectId/executable` (the `GET` open to the
  owning student or any teacher/admin, matching every other project
  sub-resource). Admin `resetProject` now clears a project's executable
  and its GridFS blob too, so a full reset is actually complete.
- **Per-project-type submission deadlines** — an admin-configured
  deadline for each of the 4 fixed project types, applying to every
  student. New `Settings.deadlines` subdocument; `GET
  /api/settings/deadlines` is open to all authenticated roles (students
  included), unlike the broader admin/teacher-only `GET /api/settings`;
  writes go through the existing admin-only `PUT /api/settings`. New
  `DeadlineBadge` component renders a **static** (no live ticking,
  recomputed fresh on each render/page load) countdown/overdue badge next
  to `StatusBadge`. Deadlines are informational only — nothing rejects a
  late submission.

Both features touched `ProjectCard`, `DashboardPage`, `ProjectDetailPage`,
`StudentProjectsPage`, and `SettingsPage`. `client/src/api/client.js`'s
fetch wrapper was updated to skip forcing `Content-Type: application/json`
when the request body is `FormData`, so the executable upload doesn't
corrupt the browser's own multipart boundary.

**Verified**: client build (`npm run build`) and a full backend
`require()` smoke check both pass; the new routes were confirmed to
reject unauthenticated requests (401) against a locally-run dev server.

## Phase 36 — Config Page Rename & Layout
**Status:** Done

Two small follow-ups from user feedback on Phase 35's admin UI:

- Renamed the "Sync Settings" page and nav link to **Config**
  (`SettingsPage.jsx`, `StudentListPage.jsx`) now that the page hosts more
  than just sync settings, giving each section its own sub-heading
  ("Commit Synchronization" / "Submission Deadlines") for clarity.
- Placed the two boxes side by side in a responsive
  `grid grid-cols-1 lg:grid-cols-2` (stacking on narrower widths),
  widening the page container from `max-w-2xl` to `max-w-5xl` to fit.

**Verified**: client build passes.

## Phase 37 — Campus-Wise Deadline Overrides
**Status:** Done

Phase 35's deadlines could only be set once per project type, globally.
Admins now need deadlines to vary **per campus** too — e.g. Campus A's
"Desktop Application" deadline differing from Campus B's. The existing
global-per-type `Settings.deadlines` becomes a **fallback/default tier**;
a new `Settings.campusDeadlines` — a Mongoose `Map` keyed by campus id
(campuses are open-ended and admin-managed, unlike the fixed 4 project
types, so a Map fits better here than named fields) — holds per-campus
overrides with the same 4 fields. Resolution
(`settingsService.resolveDeadlinesForCampus`) merges the campus override
over the default; a campus with no override, or a field left blank within
one, transparently falls through to the default — this also means a
campus-tier `null` means "use the default," not "explicitly no deadline,"
an accepted tradeoff given deadlines are informational only.

`GET /api/settings/deadlines` gained an optional `?studentId=` query
param so a teacher/admin viewing a specific student's project resolves
*that student's* campus, not their own — `ProjectDetailPage` now
sequences its deadlines fetch after `getProject()` resolves (it needs the
project owner's id first), while `StudentProjectsPage` already had
`studentId` from its route. A student may only pass their own id (403
otherwise); a bad or missing id 404s. New admin endpoints `GET`/`PUT
/api/settings/campus-deadlines(/:campusId)` back a new "Per-Campus
Deadlines" table on the Config page — campus rows × 4 project-type
columns, inactive campuses visually marked (a deactivated campus can
still have currently-enrolled students), a single "Save All" using
`Promise.allSettled` (not `Promise.all`, so one campus's failed save
can't discard the others' successful ones) followed by a refetch to
resync local state from what's actually persisted.

Also, per user feedback that the deadline badge blended into the card
instead of reading as an alert, `DeadlineBadge` switched from a soft
`/10`-opacity tint to a solid crimson fill (`bg-danger text-white`) for
the overdue/urgent states, reserving red for genuine urgency while the
far-out state stays neutral gray.

**Verified**: client build and a full backend `require()` smoke check
both pass; the new endpoints were confirmed to reject unauthenticated
requests against a locally-run dev server.

## Build Next (Not Yet Started)

Scoped but unbuilt work, kept out of the numbered phase list above —
nothing here has a phase number because none of it has been started.
Promote an item into a numbered `## Phase N` entry once it's actually
built.

### Effort, Risk & Completion Analytics

**Status:** Planned — scoping only, no implementation yet

Came out of a feasibility review of what student/batch analytics can
honestly be built from data already captured (`Commit`, `Project`,
the Marks Portal sheet) with **no new GitHub calls, no static-analysis
tools, and no new third-party integrations** — only new aggregation
code over existing fields. Items are ordered build-now → build-next;
nothing below has been implemented.

**Build now — cheap, high-signal, each is one new aggregation + one chart:**

- [ ] **Effort vs. Outcome scatter** — per-student commit activity
      (active weeks / total commits) plotted against `Total marks`
      from the Marks Portal sheet. The single highest-leverage chart
      in this set — feeds a 4-quadrant intervention framework (Top
      Performer / Needs Concept Help / Quiet Achiever / At Risk).
- [ ] **At-risk student list** — rule-based: no commits in ≥ 2 weeks
      with a repo already submitted, AND/OR status stuck past the
      batch's median time for that stage, AND/OR low/no marks.
      Produces a ranked list for outreach, not a hunch.
- [x] **Project completion funnel** — snapshot count of all 480
      projects (120 students × 4) by `status`: Not Started → Problem
      Selected → Repository Submitted → In Progress → Completed.
      Shows exactly where the batch is bottlenecked right now. **Done —
      Phase 31's Project Health tab / Overview status-distribution bar**,
      via `GET /api/analytics/project-health`'s `statusCounts`, both
      overall and per campus.
- [ ] **Major vs. Minor comparison** — average of the 3 Minor project
      marks vs. the Major project mark, per student and batch-wide.
      Flags students coasting on Minors but stalling on the Major, or
      the reverse.
- [ ] **Performance distribution histogram** — bucketed histogram of
      `Total marks` across all 120 students, and per project type.
      Reveals whether the cohort clusters, splits into two humps, or
      has a long tail.

**Build next — real value, more UI/logic effort:**

- [ ] **Student × Project-Type heatmap** — 120×4 matrix of marks per
      student per project type. A reframed, honest substitute for the
      originally-requested "skill" heatmap — a true skill heatmap
      (React vs. SQL vs. testing) would need tech-tagging this system
      doesn't do.
- [ ] **Active-weeks / consistency score** — per-student ratio of
      weeks-with-≥1-commit over weeks-since-submission, built on top
      of the week-bucketing `analyticsService.getWeeklyAnalytics`
      already computes.
- [ ] **Commit size distribution / mega-dump flag** — per-project
      distribution of commit `additions`/`deletions`/`filesChanged`;
      flags a single commit responsible for most of a project's total
      diff, especially one dated within 48h of submission. **Partially
      done:** Phase 31 surfaced the raw `additions`/`deletions`/
      `filesChanged` totals (system-wide and per-student, per week) in
      the Commit Activity tab, but the distribution/mega-dump-flag
      analysis itself is still unbuilt.

**Deliberately deferred/skipped** (weak or gameable signal, revisit
only if the above proves genuinely useful in practice):
commit-message hygiene, README/test-file touch-rate (file-level data
is only lazily hydrated, not systematic), and author-email mismatch
detection (legitimate GitHub accounts commonly use multiple/noreply
emails, so this needs careful framing as "worth a look," not an alert,
before it's worth building).

### Course Health Metrics

**Status:** Planned — scoping only, no implementation yet

Distinct from the item above: these answer "is the course working," not "how
is this student doing" — cohort/course-level signals, still built
entirely from data already captured, no new integrations.

- [ ] **Stage dwell-time (bottleneck finder)** — median time spent in
      each status stage, across all 480 projects. Pinpoints exactly
      where in the pipeline the batch loses time — e.g. an unusually
      long Problem-Selected → Repository-Submitted gap signals unclear
      repo-setup instructions, not a student problem.
- [ ] **Weekly participation rate** — % of the 120 students who
      committed anything in a given week, plotted across the whole
      term (not commit volume — just "who showed up"). A pacing
      signal (e.g. a predictable mid-term dip) distinct from any one
      student falling behind.
- [ ] **Registration-to-first-activity lag** — time between
      `User.createdAt` and a student's first real project action
      (problem statement selected or repo submitted), averaged
      batch-wide. A consistently large lag signals an onboarding/
      orientation gap in the course itself.
- [ ] **Marks-vs-Viva correlation** — batch-wide correlation between
      project marks and viva marks. A meaningful mismatch (strong
      project marks, weak viva) is a course-integrity/understanding
      signal worth watching at the cohort level, before it's ever used
      to flag an individual.
- [x] **Sync/data-health rate** — % of projects currently sitting at
      `lastSyncStatus = "error"`. The one purely operational metric
      here: tells the instructor how much of the batch is actually
      invisible right now (deleted/renamed/access-revoked repo) versus
      genuinely inactive. Near-zero computation — the field already
      exists, just needs aggregating. **Done — Phase 31's** Project
      Health tab (`syncErrorCount` + Overview's Sync Health card) and
      the actionable `syncErrors` list linking to each affected
      student's projects.
- [ ] **Cumulative completion curve** — % of all 480 projects that
      have reached `Completed`, tracked weekly across the term (a
      trend line, not a snapshot). Shows whether the course as a whole
      is on pace to finish by term-end, and how this term compares to
      where it "should" be by this point.

### Email-Domain-Based Role Assignment

**Status:** Deferred — not built

Requested during Phase 19: registrations with an `@newtonschool.co`
email should default to `admin`, everything else to `student`
(replacing the current hardcoded `role: student` in
`authService.registerStudent`/`POST /api/auth/register`). Flagged
because self-registration has no email verification or
domain-ownership proof anywhere in this app today — anyone could type
an unverified `@newtonschool.co`-looking address into the registration
form and be instantly granted admin rights, a more severe
privilege-escalation gap than the already-accepted interim
password-reset issue (Phase 18), since it grants full admin instead of
access to one account. Hold off until there's some form of
verification (e.g. domain match plus a manual approval step, or real
SSO/email verification) rather than instant self-service admin —
revisit this together with Phase 18.