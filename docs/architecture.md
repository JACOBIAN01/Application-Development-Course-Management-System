# Architecture

## Overview

```text
React + Tailwind (client/)
       ↓  HTTP (fetch, credentials: include)
Express API (server/)
       ↓
MongoDB (Mongoose)
       ↓
External Integrations
   ├── GitHub REST API
   └── Google Sheets API
```

The frontend never talks to MongoDB, GitHub, or Google Sheets directly — every
external call and every business rule is enforced by the Express API.

## Backend layering

```text
Request
  ↓
Route            (server/src/routes/*.js)
  ↓
Middleware       (auth, role, ownership)
  ↓
Controller       (server/src/controllers/*.js)
  ↓
Service          (server/src/services/*.js)
  ↓
Model / External API
```

- **Routes** declare method + path + middleware chain + controller. No
  business logic lives here.
- **Controllers** read the request, call a service, shape the JSON response,
  and forward errors to the central error handler via `next(error)`.
- **Services** hold the actual business logic (`projectService`,
  `authService`, `googleAuthService`, `commitSyncService`, `githubService`,
  `problemStatementService`, `vivaService`, `timelineService`,
  `settingsService`, `campusService`, `teamService`, `teamRosterService`,
  `capstoneMarkService`, `capstoneSheetService`, `analyticsService`,
  `teamAnalyticsService`). Controllers do not talk to Mongoose models or
  external APIs directly except in the few small read-only cases where a
  controller queries a model itself (e.g. `commitController` reading
  `Commit`).

## Middleware chain

Applied per-route, in order:

1. `requireAuth` (`server/src/middleware/auth.js`) — reads the `token`
   httpOnly cookie, verifies the JWT, loads `req.user` from MongoDB.
2. `requireRole(...roles)` (`server/src/middleware/requireRole.js`) — rejects
   with 403 unless `req.user.role` is in the allowed list.
3. `loadProject` (`server/src/middleware/projectAccess.js`) — loads
   `req.project` by `:projectId`, 404s if missing/invalid.
4. `requireProjectOwner` / `requireProjectAccess` (same file) — ownership
   check for mutating project routes vs. read-only access for the owning
   student plus any teacher/admin.
5. `loadTeam` / `requireTeamAccess` / `requireTeamViewAccess`
   (`server/src/middleware/teamAccess.js`) — the same owner-or-staff
   pattern as `loadProject`/`requireProjectAccess` above, applied to
   `/api/teams/:teamId` routes: `requireTeamAccess` requires an active
   team member (mutating routes), `requireTeamViewAccess` additionally
   allows any teacher/admin (read routes).
6. `requireSyncSecret` (`server/src/middleware/requireSyncSecret.js`) — used only
   by `POST /api/internal/sync-sweep`, in place of the JWT cookie chain
   above, since that route is called server-to-server with no logged-in
   user (see "GitHub commit synchronization" below).

## Authentication and authorization

- JWT signed with `JWT_SECRET`, stored in an httpOnly, `sameSite: lax`
  cookie named `token` (see `authController.setAuthCookie`). The frontend
  never reads or stores the token directly — every `fetch` call uses
  `credentials: "include"`.
- Three roles: `student`, `teacher`, `admin` (`server/src/constants/index.js`).
  Students own projects; teachers and admins have read-only visibility across
  all students' projects. Admins additionally control sync frequency
  (Phase 14).
- Authorization is enforced only on the backend — the frontend hides
  unavailable actions for UX (e.g. `ProjectCard` only renders action buttons
  when the relevant callback prop is passed) but this is never the security
  boundary.

## Central error handling

Every controller catches into `next(error)`. A single Express error
middleware in `server/src/app.js` maps `AppError` (`server/src/utils/AppError.js`,
`{ message, statusCode }`) to `{ error: message }` with the given status
code, and masks any non-`AppError` failure as a generic 500 (`"Something
went wrong. Please try again."`) while logging the real error server-side.

## GitHub commit synchronization

```text
External trigger (GitHub Actions scheduled workflow) → POST /api/internal/sync-sweep
       ↓
runSyncSweep(): find projects with a submitted repository whose
lastSyncedAt is null or older than the configured frequency
       ↓
commitSyncService.syncProjectCommits(project) per due project
       ↓
githubService.listCommitsSince(owner, name) — full history, every time
       ↓
filter out SHAs already stored → insertMany(new commits, ordered: false)
       ↓
update project.lastSyncedAt / lastSyncStatus / lastSyncError
```

- **Sync is triggered externally, not by an in-process timer** (Phase 22).
  The app previously ran its own hourly `setInterval` inside the server
  process, but that isn't reliable on hosting where the server can spin
  down when idle (e.g. Render's free tier) — the timer simply doesn't run
  while the process is asleep. Instead, `POST /api/internal/sync-sweep`
  (`server/src/routes/internalRoutes.js`) is meant to be called on a
  schedule by something outside the app itself — a GitHub Actions
  scheduled workflow (`.github/workflows/sync-sweep.yml`) running a
  `curl` command; a Render Cron Job would work identically but costs
  money per run with no free tier, so GitHub Actions' free scheduled
  minutes were chosen instead — authenticated by a shared secret
  (`requireSyncSecret` middleware, `X-Sync-Secret` header checked against
  `SYNC_TRIGGER_SECRET` with a timing-safe comparison, fails closed if the
  secret isn't configured) rather than the normal JWT cookie, since there's
  no logged-in user in a server-to-server call. It calls the same
  `runSyncSweep()` used everywhere else, re-reading the configured
  `syncFrequency` from the `Settings` singleton on every call, so an admin
  changing it (Phase 14) takes effect on the next external trigger.
- The admin's manual "Sync Now" (`POST /api/settings/sync-now`, Phase 21)
  calls the same function with `force: true`, ignoring the due-time check
  entirely — a separate, on-demand override, unrelated to the external
  scheduling trigger above.
- **Full history is re-fetched on every sync, deliberately** (Phase 24 —
  a confirmed data-integrity bug fix). GitHub's commit-list `since` filter
  matches each commit's own author date, not when it was pushed — so
  narrowing by `since: project.lastSyncedAt` (the previous design) meant
  a commit authored before a sync ran but *pushed* afterward would be
  silently and permanently excluded by every subsequent sync, since the
  cursor would already sit past that commit's date. This matters
  specifically because commits in this workflow are routinely authored
  well before they're pushed. Confirmed live against a real project: 11
  real commits were missing this way. The fix removes the `since`
  narrowing entirely and relies solely on the existing-SHA check
  (`Commit.find(..., sha: { $in: shas })`) plus the DB's unique index to
  determine what's actually new — `project.lastSyncedAt` is still updated
  after each sync, but only for the due-time check above and the "last
  synced" UI display, never as a fetch cursor again.
- One project's GitHub failure never stops the sweep for the rest
  (`server/src/services/syncScheduler.js` catches per-project).
- Deduplication is defense in depth: an application-level "already have this
  SHA" check, plus a MongoDB compound unique index on `(project, sha)`
  (`server/src/models/Commit.js`) as the real concurrency guarantee.
- Per-file diffs (`files`, `detailFetchedAt` on `Commit`) are **not** fetched
  during sync. They're fetched lazily on first commit-detail view
  (`commitSyncService.hydrateCommitDetail`) and cached permanently — both to
  avoid unnecessary GitHub API calls and because a captured diff must survive
  even if the source repository is later changed or deleted (historical
  integrity).

## Week-bucketing (Phase 10 → Phase 17 forward-compatibility)

`server/src/utils/weekGrouping.js` exports a generic
`groupByWeek(items, getDate, referenceDate)` that buckets any list of dated
items into 1-indexed weeks relative to an arbitrary reference date.
`timelineService.js` (Phase 10) calls it with a single project's first
commit as the reference, producing per-project relative weeks. This was
deliberately extracted rather than inlined so the cross-student
aggregation dashboard (`analyticsService.getWeeklyAnalytics`, Phase 17)
could call the same utility with a shared global reference date — the
earliest commit system-wide — without reworking Phase 10. That
forward-compatibility bet paid off with no changes needed to either
`timelineService.js` or `weekGrouping.js` itself.

The Analytics Dashboard this powers has since grown well beyond the
original weekly trend view — see `docs/api.md` → Analytics for the
current `/api/analytics/weekly` and `/api/analytics/project-health`
response shapes, and `docs/phases.md` (Phase 17, 21, 31, and 32) for how it evolved.

## Frontend structure

```text
client/src/
├── api/          one fetch wrapper module per resource (auth, projects,
│                 problemStatements, commits, viva, marks, students, users,
│                 teams, campuses, analytics, settings)
├── components/   reusable, mostly presentational (ProjectCard, Modal,
│                 AppHeader, StatusBadge, Timeline, DiffView, ...)
├── context/      AuthContext — the only global client state (current user)
├── pages/        one component per route
└── App.jsx       route table
```

- `client/src/api/client.js` is the single `fetch` wrapper (base URL,
  `credentials: "include"`, JSON parsing, error surfacing) that every
  `api/*.js` module builds on.
- `AuthContext` (`client/src/context/AuthContext.jsx`) is the only global
  state; everything else is local `useState` per page/component, per
  `.claude/rules/frontend.md` (no state library, no global store for local
  concerns).
- Role-based routing: `HomePage.jsx` renders `DashboardPage` for
  `role === "student"` and `StudentListPage` for teacher/admin. There is no
  separate admin-specific landing page — admins get the same read-only
  student browser as teachers, plus additional "Sync Settings" and
  "Campuses" links (`AppHeader`'s `actions` slot) and access to
  `/admin/settings` (`SettingsPage`) and `/admin/campuses`
  (`CampusListPage`), all gated server-side by `requireRole(ROLES.ADMIN)`.
  Campus scoping (see `docs/product-requirements.md` §5a) only affects
  problem statement selection exclusivity — it does not restrict this
  read-only visibility, which stays global across all campuses.
- `ProjectCard` is role-agnostic: it only renders the "Select Problem
  Statement" / "Submit Repository" action buttons when the corresponding
  callback prop is passed, so the same component serves the student
  dashboard (mutating) and teacher/admin views (read-only) without a
  role prop or branching.
- Shared `AppHeader` and `Modal` components (Phase 15) centralize the header
  (identity + logout, optional back-link and action slot) and the modal
  shell (backdrop, `role="dialog"`, Escape-to-close, backdrop-click-to-close)
  so every page/modal behaves consistently.

## What this app deliberately does not use

Per `.claude/CLAUDE.md`, no microservices, Kafka, Redis, GraphQL, CQRS,
event buses, WebSockets, or workflow engines. Synchronization is a plain
interval timer; state is either in MongoDB or in a single React context.
