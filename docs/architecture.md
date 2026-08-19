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
  `authService`, `commitSyncService`, `githubService`,
  `problemStatementService`, `vivaService`, `timelineService`,
  `settingsService`). Controllers do not talk to Mongoose models or external
  APIs directly except in the few small read-only cases where a controller
  queries a model itself (e.g. `commitController` reading `Commit`).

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
syncScheduler (hourly check)
       ↓
runSyncSweep(): find projects with a submitted repository whose
lastSyncedAt is null or older than the configured frequency
       ↓
commitSyncService.syncProjectCommits(project) per due project
       ↓
githubService.listCommitsSince(owner, name, project.lastSyncedAt)
       ↓
filter out SHAs already stored → insertMany(new commits, ordered: false)
       ↓
update project.lastSyncedAt / lastSyncStatus / lastSyncError
```

- `server/src/services/syncScheduler.js` wakes up every hour
  (`CHECK_INTERVAL_MS`) via a plain `setInterval` — no new dependency — and
  re-reads the configured `syncFrequency` from the `Settings` singleton on
  every sweep, so an admin changing it (Phase 14) takes effect on the next
  check without a restart.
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
deliberately extracted rather than inlined so the planned Phase 17
cross-student aggregation dashboard can call the same utility with a shared
global reference date, without reworking Phase 10.

## Frontend structure

```text
client/src/
├── api/          one fetch wrapper module per resource (auth, projects,
│                 problemStatements, commits, viva, students, settings)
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
  student browser as teachers, plus an additional "Sync Settings" link
  (`AppHeader`'s `actions` slot) and access to `/admin/settings`
  (`SettingsPage`), both gated server-side by `requireRole(ROLES.ADMIN)`.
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
