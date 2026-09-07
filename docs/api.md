# API Reference

Base path: `/api`. All responses are JSON. Errors are always
`{ "error": "<message>" }` with an appropriate HTTP status code — see
`server/src/utils/AppError.js` and the central handler in
`server/src/app.js`. A 500 always returns the generic message "Something
went wrong. Please try again." regardless of the underlying cause.

Authentication is a JWT in an httpOnly `token` cookie, set on
register/login and cleared on logout. Every protected endpoint below
requires this cookie (sent automatically by the browser); there is no
separate `Authorization` header scheme for the frontend.

Roles: `student`, `teacher`, `admin`.

---

## Auth — `/api/auth`

### `POST /api/auth/register`
Public. Creates a **student** account (teacher/admin accounts are not
self-service) and its four project slots, sets the auth cookie.

Body: `{ name, email, password, urn }` — `urn` is required for every
student registrant (400 otherwise); not required when `email` ends in
`@newtonschool.co`, which registers a teacher account instead. `password`
must be ≥ 8 characters. 409 if the email or (when provided) URN is
already taken.

Response `201`: `{ user: { id, name, email, urn, role } }`

If the new student has a URN, a best-effort roster row (URN, name, email)
is added to the Marks Portal Google Sheet (Phase 23) — never fails the
registration itself if the Sheets write fails.

### `POST /api/auth/login`
Public. Body: `{ email, password }`. 401 on invalid credentials (same
message for "no such user" and "wrong password" — doesn't reveal which).

Response `200`: `{ user: { id, name, email, urn, role } }`

### `POST /api/auth/logout`
Public (no-op if not authenticated). Clears the auth cookie.

Response `204`, no body.

There is no self-service password reset — see
`POST /api/students/:studentId/reset-password` under Students below
(Phase 26), or `POST /api/users/:userId/reset-password` under Users
(admin/teacher targets) below.

### `GET /api/auth/me`
Requires auth. Returns the current session's user.

Response `200`: `{ user: { id, name, email, urn, role } }`

### `PUT /api/auth/email`
Requires auth. Lets a logged-in user correct their own email — most
relevantly a student who registered with a personal address and has no
campus as a result. Body: `{ email }`. 409 if another account already has
this email. Never re-evaluates role, only campus (student accounts only)
— see the code comment on `authController.updateEmail` for why re-checking
role here would be a privilege-escalation bug.

Response `200`: `{ user: { id, name, email, urn, role } }`

### `PUT /api/auth/urn`
Requires auth, **student** role (400 for teacher/admin). Lets a student
self-report a missing or incorrect URN — most relevantly a student who
registered before URN became mandatory (Phase 33) and has never had one.
Body: `{ urn }`, required. 409 if another account already has this URN.
Best-effort creates the student's Marks Portal / Viva Marks roster row if
one doesn't already exist (same self-healing pattern as registration).

Response `200`: `{ user: { id, name, email, urn, role } }`

---

## Projects — `/api/projects`

A "project" always belongs to exactly one student and is one of the four
fixed types. See `docs/data-model.md` for the full shape; the API-facing
`project` object below is the same shape everywhere it appears
(`projectController.toPublicProject`):

```json
{
  "id": "...",
  "type": "Major Project",
  "status": "In Progress",
  "problemStatement": { "title": "...", "description": "...", "selectedAt": "...", "canChange": true } | null,
  "repository": { "url": "...", "submittedAt": "...", "canChange": true } | null,
  "aiChatHistoryLink": { "url": "...", "submittedAt": "..." } | null,
  "executable": { "filename": "...", "size": 0, "submittedAt": "..." } | null,
  "lastSyncedAt": "...",
  "lastSyncStatus": "ok" | "error" | null,
  "lastSyncError": "..." | null,
  "commitCount": 0
}
```

`canChange` is `true` until the student's one allowed change (for that
field, on that project) has been used — see the one-time-change rules
below.

### `GET /api/projects`
Requires auth, **student** role. Returns the authenticated student's own 4
projects (auto-provisions any missing slots first).

Response `200`: `{ projects: [project, ...] }`

### `GET /api/projects/:projectId`
Requires auth. The owning student, or any teacher/admin, may view. 403 for
any other student. 404 if `:projectId` is invalid or doesn't exist.

Recalculates and persists `status` before responding (see
`docs/data-model.md` → status derivation).

Response `200`: `{ project, student: { id, name, email, urn } }` — `student`
is always the **project's owner**, not the requesting user (relevant when a
teacher/admin is viewing).

### `POST /api/projects/:projectId/problem-statement`
Requires auth, must be the **owning student** (403 otherwise, including for
teachers/admins — this is a mutating action). Body: `{ sheetId }`.

400 if the student has no campus and/or no URN (Phase 34) — exclusivity
below is keyed on campus, so a campus-less student would otherwise be
pooled with every other campus-less student instead of scoped correctly.

The first selection is unrestricted. A student may then change their
selection **exactly once** per project (`problemStatement.canChange` on the
current project reflects whether that change is still available); a further
attempt after that is rejected (409). 409 also applies if the requested
`sheetId` was already chosen by another student (checked against Google
Sheets, then re-checked via the database's partial unique index as the real
concurrency guard — two students can race past the first check, but only
one `save()` wins). Changing the selection releases the previously chosen
sheet row back to "Not Chosen" (best-effort mirror write).

Response `200`: `{ project }`

### `POST /api/projects/:projectId/repository`
Requires auth, must be the **owning student**. Body: `{ url }` — must match
`https://github.com/{owner}/{repo}`; the repository is verified to actually
exist via the GitHub API before it's stored (400 for a malformed URL, 404 if
GitHub reports the repo doesn't exist/isn't public).

The first submission is unrestricted. A student may then change their
repository **exactly once** per project (`repository.canChange` reflects
whether that change is still available); a further attempt after that is
rejected (409). ⚠️ **Changing the repository permanently deletes this
project's previously captured commits** and resets sync state so the new
repository is synced fresh from full history — an explicit, user-directed
exception to the "commits are immutable" rule elsewhere in this app,
scoped to the owning student's own one-time choice. The frontend must warn
the student clearly before they confirm a repository change.

Also updates the matching repo-link column (by project type) in the
student's Marks Portal roster row (Phase 23), best-effort — creates the
row first if one doesn't already exist for that URN (self-healing).

Response `200`: `{ project }`

### `POST /api/projects/:projectId/ai-chat-history-link`
Requires auth, must be the **owning student**. Body: `{ url }` — validated
only as a generic `http`/`https` URL (400 otherwise); no domain allowlist,
no GitHub-style existence check. Unlike problem statement/repository, this
field has **no one-time-change restriction** — a student may resubmit it
as often as needed.

Response `200`: `{ project }`

### `POST /api/projects/:projectId/repository/verify`
Requires auth, must be the **owning student**. Body: `{ url }`. Parses and
verifies the URL against GitHub (same checks as submission) **without
persisting anything** — lets the frontend confirm a repository is
accessible and public before the student commits to submitting or changing
it. 400 if the repository is private.

Response `200`: `{ repository: { url, owner, name, fullName, description, defaultBranch } }`

### `POST /api/projects/:projectId/executable`
Requires auth, must be the **owning student**. `Desktop Application` and
`Mobile Application` projects only (400 for the other two types) — this is
**additional** to the repository requirement, not a replacement. Body:
`multipart/form-data` with a single `file` field. 400 if the extension
doesn't match the project's type (`.dmg` for Desktop, `.apk` for Mobile —
checked server-side against the filename, not the reported MIME type,
which is unreliable for these formats). 400 if the file exceeds 50MB or no
file is provided.

Unlike repository, **resubmission is unlimited** — a student may replace
their uploaded file as often as needed; there is no `changedAt` lock. The
file is stored in MongoDB via GridFS, not on local disk.

Response `200`: `{ project }`

### `GET /api/projects/:projectId/executable`
Requires auth, owning student or teacher/admin. Streams the submitted file
back with an `attachment` `Content-Disposition`. 404 if nothing has been
submitted yet.

### `GET /api/projects/:projectId/timeline`
Requires auth, owning student or teacher/admin. Purely derived from captured
commits, grouped into weeks relative to the project's first commit (see
`docs/architecture.md` → week-bucketing).

Response `200`:
```json
{
  "weeks": [
    {
      "weekNumber": 1,
      "startDate": "...",
      "endDate": "...",
      "commitCount": 3,
      "commits": [
        { "sha": "...", "message": "...", "author": "...", "committedAt": "...",
          "url": "...", "additions": 0, "deletions": 0, "filesChanged": 0 }
      ]
    }
  ]
}
```
`weeks: []` if no commits have been synced yet.

### `GET /api/projects/:projectId/commits/:sha`
Requires auth, owning student or teacher/admin. 404 if no commit with that
SHA exists for this project. On first request for a given commit, lazily
fetches and permanently caches the per-file diff from GitHub
(`hydrateCommitDetail`) — capped at 30 files and ~20,000 characters of patch
text per file; a fetch failure is swallowed and simply leaves `files: []`
for this request (the commit's core data is still returned; a later request
can retry the diff fetch).

Response `200`:
```json
{
  "commit": {
    "sha": "...", "message": "...", "author": "...", "committedAt": "...",
    "url": "...", "additions": 0, "deletions": 0, "filesChanged": 0,
    "files": [ { "filename": "...", "status": "...", "additions": 0, "deletions": 0, "patch": "..." } ]
  }
}
```

---

## Problem Statements — `/api/problem-statements`

### `GET /api/problem-statements`
Requires auth, **student** role. Reads live from the configured Google
Sheet, filtered to statements not yet chosen by anyone. 502 if the sheet is
unreachable/misconfigured.

Response `200`: `{ problemStatements: [{ sheetId, title, description }] }`

---

## Viva Marks — `/api/viva`

### `GET /api/viva/me`
Requires auth, **student** role. Looks up the caller's own `urn` in the Viva
Marks sheet. A student with no `urn`, or one not yet listed in the sheet,
simply gets nulls — not an error. Marks are read-only; there is no endpoint
for a student to write viva marks.

Response `200`: `{ viva: { viva1: number | null, viva2: number | null } }`

---

## Marks — `/api/marks`

### `GET /api/marks/me`
Requires auth, **student** role. Looks up the caller's own `urn` in the
Marks Portal sheet (Phase 23) — a separate sheet from Viva Marks above;
these are never combined into one total. A student with no `urn`, or one
not yet listed in the sheet, gets nulls — not an error. 502 if the sheet
is unreachable. Read-only; marks are entered by teachers directly in the
sheet, never through this app.

Response `200`:
```json
{
  "marks": {
    "majorProject": number | null,
    "terminalProject": number | null,
    "desktopProject": number | null,
    "mobileProject": number | null,
    "total": number | null
  }
}
```

---

## Students — `/api/students`

### `GET /api/students`
Requires auth, **teacher or admin** role. Lists every student account.

Response `200`: `{ students: [{ id, name, email, urn }] }`

### `GET /api/students/:studentId/projects`
Requires auth, **teacher or admin** role. Same `project` shape as
`GET /api/projects`, but for the given student, read-only for this GET.
404 if `:studentId` isn't a real student account.

Response `200`: `{ student: { id, name, email, urn }, projects: [project, ...] }`

### `POST /api/students/:studentId/projects/:projectId/clear-repository`
Requires auth, **admin only** (Phase 25 — not teacher). Fully undoes a
repository submission for the named student's project: clears
`repository` entirely (including `changedAt`, so the student's own one
allowed change is unaffected — this is an admin undo, not a change they
made), **permanently deletes that project's captured commits**, and
resets sync state. Best-effort clears that project's repo-link cell in
the Marks Portal sheet (Phase 23). 404 if the student or project (scoped
to that student) doesn't exist.

Response `200`: `{ project }`

### `POST /api/students/:studentId/projects/:projectId/reset`
Requires auth, **admin only**. All of the above, plus clears the
selected problem statement (releasing it back to "Not Chosen" in the
Problem Statements sheet if one was selected) and forces `status` back
to `Not Started` directly — bypassing the normal sticky-`Completed`
derivation, since this is an explicit full wipe, not routine activity.
Does **not** delete the `Project` document itself (the app always
maintains exactly 4 slots per student; deleting it would just cause a
blank one to reappear on next load) — this fully resets it in place.

Response `200`: `{ project }`

### `POST /api/students/:studentId/reset-password`
Requires auth, **admin only** (Phase 26). Body: `{ newPassword }`
(optional). If provided, it must be ≥ 8 characters (400 otherwise) and
is used as-is; if omitted, a random password is generated instead.
Either way, overwrites the student's password hash and returns the
plaintext exactly once — it is never stored or logged. The admin is
responsible for relaying it to the student out of band (chat, in
person, etc.); there is no emailed link. Replaces the earlier
interim insecure `POST /api/auth/reset-password` (email-only,
no ownership proof) and a subsequent emailed-reset-link design that
was abandoned because it required a custom domain verified with an
email-sending provider, which isn't available here — see Phase 18 and
Phase 26 in `docs/phases.md`.

Response `200`: `{ password }`

### `DELETE /api/students/:studentId`
Requires auth, **admin only**. Hard-deletes the student: all their
captured commits, then all 4 projects, then the account itself — no
soft-delete/undo. Best-effort releases any problem statements they had
selected and clears their Marks Portal roster row (blanked, not row-
deleted, to avoid shifting other rows). Viva Marks sheet data is
deliberately left untouched (out of scope — see `docs/phases.md`, Phase
25). 404 if `:studentId` isn't a real student account.

Response `204`, no body.

---

## Users — `/api/users`

### `GET /api/users`
Requires auth, **admin only** (Phase 27). Lists every account regardless
of role — unlike `GET /api/students`, which only ever returns students
and is also available to teachers. Exists so an admin can see who the
other admins/teachers are, which `GET /api/students` can't show.

Response `200`: `{ users: [{ id, name, email, urn, role }] }`, sorted by
role then name.

### `POST /api/users/:userId/reset-password`
Requires auth, **admin only**. Resets the password of another **admin or
teacher** account — extends the Phase 26 admin-manual-reset pattern to
non-student roles, sharing its `generateRandomPassword`/`hashPassword`
helpers (`server/src/utils/password.js`). Body: `{ newPassword }`
(optional, same ≥ 8 character rule as the student endpoint).

Explicitly rejects two cases the student endpoint doesn't need to worry
about: 400 if `:userId` is the acting admin's own id ("cannot reset your
own password from here" — no self-reset via this action), and 404 if
`:userId` doesn't resolve to an admin or teacher account (re-scoped
server-side the same way `resetStudentPassword` re-scopes to `role:
student`, so this endpoint can never be used against a student account
regardless of what id is passed).

Response `200`: `{ password }`

---

## Analytics — `/api/analytics`

Admin/teacher-only reporting, aggregated across every student and
project — powers the tabbed Analytics Dashboard (`AdminAnalyticsPage`,
Phase 17 → Phase 21 → Phase 31). Both endpoints below
require `requireRole(ROLES.ADMIN, ROLES.TEACHER)`.

### `GET /api/analytics/weekly`
Cross-student commit activity, bucketed into weeks relative to the
earliest commit system-wide (`server/src/utils/weekGrouping.js`,
shared with the per-project timeline).

Response `200`:
```json
{
  "totalStudents": 0,
  "roster": [{ "id": "...", "name": "...", "campus": "..." | null }],
  "studentsWithNoCommitsEver": [{ "id": "...", "name": "...", "campus": "..." | null }],
  "weeks": [
    {
      "weekNumber": 1,
      "startDate": "...",
      "endDate": "...",
      "totalCommits": 0,
      "uniqueStudentsCommitted": 0,
      "totalAdditions": 0,
      "totalDeletions": 0,
      "totalFilesChanged": 0,
      "studentsCommitted": [
        { "id": "...", "name": "...", "campus": "..." | null,
          "commitCount": 0, "additions": 0, "deletions": 0, "filesChanged": 0 }
      ],
      "studentsNotCommitted": [{ "id": "...", "name": "...", "campus": "..." | null }],
      "comparedToPreviousWeek": [
        { "id": "...", "name": "...", "campus": "..." | null,
          "previousWeekCount": 0, "thisWeekCount": 0,
          "trend": "more" | "fewer" | "same" | "new" | "stopped" }
      ]
    }
  ]
}
```
`weeks: []` if no commits have been synced anywhere yet. `roster` is the
full current student list (independent of commit activity) — needed so
the frontend can compute a campus-scoped "Total Students" count even when
`weeks` is empty. Every per-student entry carries `campus` so the
dashboard's campus filter can recompute every number client-side without
a second request; `comparedToPreviousWeek` only includes students with
activity in either the current or previous week (see `trendFor` — a
student idle in both weeks is omitted, not shown as "same").

### `GET /api/analytics/project-health`
Project-level status/submission/sync snapshot, grouped by the owning
student's current campus (except problem-statement claim counts, which
group by the campus **snapshotted at selection time**,
`problemStatement.campus`, for consistency with
`projectService.getChosenSheetIdsForCampus`).

Response `200`:
```json
{
  "overall": {
    "totalProjects": 0,
    "statusCounts": { "Not Started": 0, "Problem Selected": 0, "Repository Submitted": 0, "In Progress": 0, "Completed": 0 },
    "repositorySubmittedCount": 0,
    "aiChatHistoryLinkSubmittedCount": 0,
    "syncErrorCount": 0,
    "problemStatementsClaimed": 0
  },
  "byCampus": {
    "<campusName>": { "...": "same shape as overall" }
  },
  "problemStatementBankSize": 0,
  "syncErrors": [
    { "projectId": "...", "studentId": "...", "studentName": "...",
      "campus": "..." | null, "projectType": "...", "lastSyncError": "..." }
  ]
}
```
`problemStatementBankSize` is one global number (count of non-`Shared`
rows currently in the Problem Statements sheet) — not per-campus, since
the row set is a single shared pool even though claim exclusivity is
per-campus (the same row may be independently claimed once per campus).
If the Sheets read fails, `problemStatementBankSize` is `null` rather
than failing the whole request — the rest of the response (all
Mongo-derived) is unaffected (see `docs/integrations.md` → Failure
handling).

---

## Settings — `/api/settings`

Admin-configured application-wide settings: the GitHub commit sync
frequency (Phase 14) and, per project type, a submission deadline — with
an optional per-campus override on top of a global default. All are
re-read fresh whenever needed, so a change takes effect immediately
without a server restart.

### `GET /api/settings`
Requires auth, **admin or teacher** role (403 for students).

Response `200`:
```json
{
  "settings": {
    "syncFrequency": "once_per_week",
    "lastSweep": {
      "ranAt": "...", "projectsChecked": 2, "synced": 2, "failed": 0, "forced": false
    } | null,
    "deadlines": {
      "Major Project": "..." | null,
      "Terminal Application": "..." | null,
      "Desktop Application": "..." | null,
      "Mobile Application": "..." | null
    }
  },
  "availableFrequencies": ["once_per_week", "twice_per_week", "three_times_per_week"]
}
```

`lastSweep` is `null` until the very first sweep has ever run; `forced`
distinguishes a manual "Sync Now" (`true`) from the externally-triggered
sweep (`false`) — see `POST /api/internal/sync-sweep` below.

### `GET /api/settings/deadlines`
Requires auth, **any authenticated role** (unlike the broader endpoint
above) — students need to see their own project deadlines but nothing
else this endpoint returns.

Optional query param `?studentId=<id>` resolves deadlines for that
student's campus instead of the caller's own — used when a teacher/admin
is viewing a specific student's project(s), since the viewer's own campus
(if any) is the wrong context there. A student may only pass their own id
(403 otherwise); teachers/admins may pass any student id (404 if not
found). Without `studentId`, resolution uses the caller's own `campus`.

Response `200`: `{ "deadlines": { "Major Project": "..." | null, ... } }`
— same shape as `settings.deadlines` above, already resolved: a campus
override (see `GET /api/settings/campus-deadlines` below) wins over the
global default when the target student belongs to a campus with one set.

Deadlines are **informational only**: the countdown badge on each project
card reflects them, but no route rejects a submission made after the
deadline has passed.

### `GET /api/settings/campus-deadlines`
Requires auth, **admin or teacher** role. Returns each campus's own
deadline **overrides** (not the merged/resolved view) — the null-filled
values an admin edits in the Config page's per-campus table.

Response `200`:
```json
{
  "campusDeadlines": [
    {
      "campusId": "...",
      "campusName": "RU",
      "isActive": true,
      "deadlines": { "Major Project": "..." | null, ... }
    }
  ]
}
```

### `PUT /api/settings/campus-deadlines/:campusId`
Requires auth, **admin** role only. Body: `{ deadlines }` — same partial,
`PROJECT_TYPES`-keyed shape as the global `deadlines` update below; a
value of `null` clears that project type's override for this campus
(falling back to the global default, **not** to "no deadline" — see
`docs/data-model.md` → Settings). 404 if `:campusId` doesn't exist. 400
for an unparseable date.

Response `200`: `{ campusId, campusName, isActive, deadlines }` — the
updated row, same shape as one entry from `GET
/api/settings/campus-deadlines` above.

### `PUT /api/settings`
Requires auth, **admin** role only. Body: `{ syncFrequency }` and/or
`{ deadlines }`, both optional (whichever is present is updated; either can
be sent alone). `syncFrequency` must be one of the three enum values (400
otherwise). `deadlines` is a partial map keyed by the four `PROJECT_TYPES`
strings — `{ "Desktop Application": "2026-01-01T00:00:00.000Z" }` updates
only that type; a value of `null` clears a type's deadline; a type omitted
from the object is left untouched. 400 for an unparseable date.

Response `200`: `{ settings: { syncFrequency, lastSweep, deadlines } }`

### `POST /api/settings/sync-now`
Requires auth, **admin** role only. Immediately syncs every project with a
submitted repository, ignoring the configured due-time check (unlike the
externally-triggered sweep below, which only syncs what's actually due
under `syncFrequency`). Does not change `syncFrequency`. Awaits the full
sweep before responding.

Response `200`: `{ settings: { syncFrequency, lastSweep, deadlines } }`

---

## Internal — `/api/internal`

Not part of the user-facing API. Meant to be called by an external
scheduler (Phase 22) rather than a logged-in user.

### `POST /api/internal/sync-sweep`
No user auth — instead requires a `X-Sync-Secret` header matching the
server's `SYNC_TRIGGER_SECRET` environment variable (timing-safe
comparison). 503 if that environment variable isn't configured on the
server (fails closed rather than running unprotected); 401 if the header
is missing or wrong. Runs the same due-time-respecting sweep as
`runSyncSweep()` (`force: false`) — only syncs projects that are actually
due under the configured `syncFrequency`. This is what replaces the old
in-process `setInterval` scheduler; see `docs/architecture.md` for why.

Response `200`: `{ summary: { ranAt, projectsChecked, synced, failed, forced: false } }`

---

## Health

### `GET /api/health`
Public. Liveness check, no auth.

Response `200`: `{ status: "ok" }`
