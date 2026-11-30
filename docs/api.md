# API Reference

Base path: `/api`. All responses are JSON. Errors are always
`{ "error": "<message>" }` with an appropriate HTTP status code — see
`server/src/utils/AppError.js` and the central handler in
`server/src/app.js`. A 500 always returns the generic message "Something
went wrong. Please try again." regardless of the underlying cause.

Authentication is a JWT in an httpOnly `token` cookie, set on
login/Google Sign-In and cleared on logout. Every protected endpoint
below requires this cookie (sent automatically by the browser); there is
no separate `Authorization` header scheme for the frontend.

Roles: `student`, `teacher`, `admin`.

---

## Auth — `/api/auth`

### `POST /api/auth/login`
Public. Body: `{ email, password }`. 401 on invalid credentials (same
message for "no such user" and "wrong password" — doesn't reveal which).
400 if the account has no password set (a Google-only account — see
`POST /api/auth/google` below).

Response `200`: `{ user: { id, name, email, urn, role } }`

### `POST /api/auth/google`
Public. The only way to create a new account — there is no self-service
password registration. Body: `{ credential }`, a Google Identity Services
ID token from the frontend's "Sign in with Google" button.

Verifies the token via `google-auth-library` (401 if invalid/expired, or
if Google reports the email as unverified), then finds the account by
Google id or email, links Google onto an existing password account by
email if one exists with no Google id yet, or creates a new one. A new
account gets the **teacher** role only when the Google-verified email
ends in `@newtonschool.co` (and, where present, the token's `hd` claim
matches) — otherwise **student**. A new student account has no `urn` set
(Google collects none); they add it afterward via `PUT /api/auth/urn`.

Response `200`: `{ user: { id, name, email, urn, role } }`, same shape as
login, and also sets the auth cookie.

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
  "problemStatement": { "title": "...", "description": "...", "selectedAt": "...", "selectedBy": "Name" | null, "canChange": true, "nextChangeAt": "..." | null, "history": [{ "title": "...", "selectedBy": "Name" | null, "selectedAt": "..." }] } | null,
  "repository": { "url": "...", "submittedAt": "...", "canChange": true } | null,
  "aiChatHistoryLink": { "url": "...", "submittedAt": "..." } | null,
  "executable": { "filename": "...", "size": 0, "submittedAt": "..." } | null,
  "buildLink": { "url": "...", "submittedAt": "..." } | null,
  "submissionLink": { "url": "...", "submittedAt": "..." } | null,
  "lastSyncedAt": "...",
  "lastSyncStatus": "ok" | "error" | null,
  "lastSyncError": "..." | null,
  "commitCount": 0
}
```

`repository.canChange` is `true` until the student's one allowed change has
been used — see the one-time-change rules below.
`problemStatement.canChange` is `true` for the project's selector at any
time; `nextChangeAt` is the end of the 24-hour cooldown (null when elapsed).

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

**Teamed Major Projects** share one problem statement, stored on the team's
primary project. Any active member may make the first pick; afterwards every
member sees it, and only the member who selected it (`problemStatement.selectedBy`)
can change it (403 for teammates). `canChange` is `false` for
everyone else.

A student may change their selection any number of times, but not within
24 hours of the previous selection (429) and not to the statement already
selected (400). 409 also applies if the requested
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
file is stored as a release asset in a private GitHub repository, not in
MongoDB or on local disk. Empty files are rejected (400).

Response `200`: `{ project }`

### `POST /api/projects/:projectId/build-link`
Requires auth, must be the **owning student**. `Desktop Application` and
`Mobile Application` projects only (400 for the other two types). Body:
`{ url }` — a link to the build hosted elsewhere (e.g. Google Drive),
validated only as a generic `http`/`https` URL (400 otherwise). Optional and
additional to the executable upload; resubmission is unlimited.

Response `200`: `{ project }`

### `POST /api/projects/:projectId/submission-link`
Requires auth, must be the **owning student**. `Major Project` only (400
otherwise). Body: `{ url }` — validated only as a generic `http`/`https`
URL (400 otherwise); resubmission is unlimited. For a teamed Major Project
the link is shared by the team: it is stored on the team's primary project,
any active member may submit or update it, and every member sees it.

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

## Teams — `/api/teams`

A "team" only exists for a `Major Project` on a campus configured for
Group mode (see `Settings.majorProjectTeamConfig` under Settings below),
and is always already fully formed by course staff via the Group Project
MasterSheet — there is no student-facing team-formation flow here. Team
membership is checked against `req.team`, loaded once by shared middleware
(`loadTeam`) for every route below that takes a `:teamId`. Public `team`
shape (`teamController.toPublicTeam`):

```json
{
  "id": "...",
  "status": "active",
  "groupName": "...",
  "members": [{ "id": "...", "name": "...", "email": "...", "urn": "...", "githubUsername": "..." | null }]
}
```

### `GET /api/teams/mine`
Requires auth, **student** role. Returns the caller's own active team, or
`null` if they're not on one (e.g. their campus is Individual mode, or
staff haven't synced them in yet).

Response `200`: `{ team }` or `{ team: null }`

### `GET /api/teams/:teamId`
Requires auth. Viewable by the team's own active members, or by any
teacher/admin — mirrors project ownership access, since
`ProjectDetailPage` is viewable by staff for any student's project and
needs this team's data too. 404 if `:teamId` is invalid or doesn't exist;
403 for a different student who isn't a member.

Response `200`: `{ team, repository: {...} | null, commitCount, lastSyncedAt, lastSyncStatus, lastSyncError }`
— the repository/commit fields describe the team's shared `primaryProject`
(same shape as a single project's own fields), not a per-member value.

### `POST /api/teams/:teamId/repository`
Requires auth, **student** role, must be an **active member** of this
team (403 otherwise). Body: `{ url }`. Any member may submit — it's
delegated straight to the same `projectService.submitRepository` used by
a solo project, against the team's `primaryProject`, so the existing
one-free-submission-plus-one-change limit, GitHub verification, and
commit-wiping-on-change transaction are all reused unchanged and shared
naturally by every member (they're operating on the same underlying
`Project` document). Also mirrors the URL into the Group Project
MasterSheet and refreshes every member's row across the ASD/ISD/DE
capstone tabs (both best-effort).

Response `200`: same repository/commitCount shape as `GET /api/teams/:teamId`.

### `POST /api/teams/:teamId/repository/verify`
Requires auth, **student** role, active member. Body: `{ url }`. Same
GitHub existence/visibility check as project repository verification,
without persisting anything.

Response `200`: `{ repository: { url, owner, name, fullName, description, defaultBranch } }`

### `PUT /api/teams/:teamId/members/me/github-username`
Requires auth, **student** role, active member. Body: `{ username }`,
verified against GitHub before being accepted (a typo just means that
member's commits keep falling back to the primary member's attribution
until corrected, rather than silently misattributing history). Used by
`commitSyncService` to attribute each captured commit on the shared
repository to its actual author rather than always crediting the primary
member. Mirrors the username into the sheet's matching Member GitHub
Account column (best-effort).

Response `200`: `{ team }`

### `GET /api/teams/:teamId/commit-breakdown`
Requires auth. Same member-or-staff view access as `GET /api/teams/:teamId`.
Per-member commit count/additions/deletions, aggregated from the team's
shared `primaryProject` commits and attributed by each member's verified
`githubUsername`.

Response `200`: `{ breakdown: [{ studentId, name, commitCount, additions, deletions }] }`

### `GET /api/teams/:teamId/capstone-marks`
Requires auth. Same member-or-staff view access as above. A student sees
only their **own** record(s); staff see the full team (up to 9 records —
3 members × ASD/ISD/DE).

Response `200`: `{ marks: [capstoneMark, ...] }`, shape:
```json
{
  "id": "...", "student": "...", "subject": "asd",
  "components": { "<rubricKey>": 0 },
  "final": 0 | null,
  "remarks": "..." | null,
  "deStacks": ["rdbms", "orm", "mongodb"],
  "deSubScores": { "rdbms": {}, "orm": {}, "mongodb": {} }
}
```
`deStacks`/`deSubScores` are only meaningfully populated for `subject: "de"`.

### `PUT /api/teams/:teamId/capstone-marks/:studentId/:subject`
Requires auth, **admin or teacher** role — no membership check, since
evaluators aren't team members. 400 if `:subject` isn't `asd`/`isd`/`de`,
or if `:studentId` isn't an actual member of this team.

For `asd`/`isd`: body `{ components, final, remarks }` — `components` is a
partial map keyed by that subject's configured rubric `key`s (400 for an
unknown key or an out-of-range value against that component's `maxMarks`);
`final` is evaluator-entered directly, same validation. For `de`: body
`{ deStacks, deSubScores, remarks }` — `final` is **never accepted from the
client**; it is always recomputed server-side (`computeDeFinal`) as the
average of the totals of whichever `deStacks` are selected, so it can never
drift from the visible per-stack sub-scores. Every save mirrors the
updated mark to the corresponding sheet tab (best-effort).

Response `200`: `{ mark: capstoneMark }`, same shape as one entry from
`GET /api/teams/:teamId/capstone-marks` above.

---

## Campuses — `/api/campuses`

Admin-managed reference data — not a fixed enum, so new campuses can be
added at any time. See `docs/data-model.md` → Campus for the model shape
and the auto-assignment/reassignment behavior triggered by these writes.
Every endpoint below requires **admin** role.

### `GET /api/campuses`
Lists every campus, including inactive ones (the admin table needs to show
and re-activate them).

Response `200`: `{ campuses: [{ id, name, emailDomain, isActive }] }`

### `POST /api/campuses`
Body: `{ name, emailDomain }`, both required.

Response `201`: `{ campus }`

### `PUT /api/campuses/:id`
Body: `{ name, emailDomain }`. 404 if `:id` doesn't exist. Changing
`emailDomain` triggers `campusService.reassignStudentCampuses()`, which
re-matches every student's stored email against the current active
campuses and updates `User.campus` where it has changed — including
clearing it if no active campus matches anymore.

Response `200`: `{ campus }`

### `POST /api/campuses/:id/deactivate`
Soft-delete: sets `isActive: false`. An inactive campus is excluded from
registration/email-domain matching, but students already assigned to it
keep their existing `campus` reference.

Response `200`: `{ campus }`

### `POST /api/campuses/:id/activate`
Reverses the above (`isActive: true`).

Response `200`: `{ campus }`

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

Response `200`: `{ viva: { viva: number | null } }` (single Viva mark, §14).

### Viva slot booking & evaluation (§14b)

All times are absolute instants (ISO strings); the UI shows them in IST.
Ownership rules (own slot vs admin) are enforced in `vivaSlotService`.

**Student** (role `student`):

| Method | Path | Notes |
|---|---|---|
| GET | `/api/viva/booking/me` | `{ status: { eligible, serverNow, booking, notice } }`. `booking.meetLink` is non-null **only** inside the join window (`joinOpensAt` ≤ now < `joinClosesAt`). `notice` = `{ type: "cancelled" \| "rescheduled", reason, from, to, at }` until dismissed. |
| POST | `/api/viva/booking/me/dismiss-notice` | |
| GET | `/api/viva/slots/available` | Own campus only; `[]` if not eligible. Seats have `state: free \| booked \| closed`; no student names, no Meet links. |
| POST | `/api/viva/slots/:slotId/book` | Body `{ seatIndex: 0-3 }`. 403 not eligible / other campus; 400 within 1 hour or bad seat; 409 already booked or seat taken. |

**Staff** (role `teacher` or `admin`; "admin" = admin only):

| Method | Path | Notes |
|---|---|---|
| PUT | `/api/viva/meet-link` | Body `{ link }` (`https://meet.google.com/xxx-xxxx-xxx`, empty clears; 409 if upcoming slots). |
| GET | `/api/viva/campuses` | Active campuses + `vivaSheetConfigured`. |
| GET | `/api/viva/instructors` | admin. For "release on behalf". |
| GET | `/api/viva/slots` | Query `from`, `to` (YYYY-MM-DD, default today → +14 days), `campusId`, `instructorId`. Seats include booked student + attendance. |
| POST | `/api/viva/slots` | Body `{ date, hours: [10..20], campusId, instructorId? }` (`instructorId` admin only). `?preview=true` validates and returns counts without writing. Existing hours are skipped. |
| DELETE | `/api/viva/slots/:slotId` | Owner/admin, only with no active booking (409). |
| GET | `/api/viva/agenda/today` | Caller's seats today with `isNow`/`isNext` and sheet mark. Admin may pass `instructorId`. |
| GET | `/api/viva/schedule/export` | Same filters as list; flat rows for CSV. |
| DELETE | `/api/viva/bookings/:bookingId` | Cancel. Admin any; instructor only in own slots. |
| PUT | `/api/viva/bookings/:bookingId` | admin. Reschedule, body `{ slotId, seatIndex }`; same campus, future, free (409). |
| PUT | `/api/viva/bookings/:bookingId/attendance` | Body `{ attendance: "present" \| "absent" \| null }`. |
| POST | `/api/viva/bookings/:bookingId/reopen-join` | Extends the join window to now + 10 min. |
| GET | `/api/viva/campuses/:campusId/free-seats` | admin. For the reschedule picker. |
| GET / POST | `/api/viva/eligibility` | POST body `{ studentIds }` (≤ 500); students without URN/campus are skipped and reported. |
| DELETE | `/api/viva/eligibility/:studentId` | Also cancels the student's active booking. |
| GET | `/api/viva/students/:studentId/report` | Student, booking, current sheet mark (`viva.error` set if the sheet couldn't be read). Projects/timeline come from the existing student/project endpoints. |
| PUT | `/api/viva/students/:studentId/mark` | Body `{ value: 0-10 \| null, expectedOldValue, force? }`. Writes the sheet; 409 if the sheet changed since `expectedOldValue` and not `force`; 400 no URN / no sheet; 502 Sheets failure. Audit-logged. |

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
    "contest": number | null,
    "total": number | null
  }
}
```

`marks.isCapstoneTeamed` is `true` for students on a Major Project team.
The Marks Portal shows the group Major Project row (from the endpoint below)
for those students and for anyone the Major Project evaluation sheets list,
even if their team was never set up in the portal.

### `GET /api/marks/me/project-breakdowns`
Requires auth, **student** role. Component-wise marks and feedback for the
caller's Terminal, Desktop and Mobile projects, from the `Terminal`,
`Desktop` and `Mobile` tabs of their campus's Marks Portal sheet (cached up
to 2 minutes). Each project is `null` until graded; a campus sheet without
these tabs gives all nulls. 502 if the sheet is unreachable.

Response `200`:
```json
{
  "breakdowns": {
    "terminalProject": { "repo", "components": [{ "label", "max", "score" }], "total", "totalMax", "remarks" } | null,
    "desktopProject": { ... } | null,
    "mobileProject": { ... } | null
  }
}
```
`remarks` comes only from the tab's "Remarks (for students)" column, and is
`null` when that column doesn't exist; the reviewer's own "Remarks" column
is never sent to students.

### `GET /api/marks/me/major-project`
Requires auth, **student** role. The caller's group Major Project marks,
read live from the Major Project evaluation sheets (see
`docs/integrations.md`, cached for up to 2 minutes). Kept separate from
`/marks/me` so a failure here never hides the other marks. A student not in
the sheets gets all nulls — not an error. 502 if a sheet is unreachable.

Response `200`:
```json
{
  "majorProject": {
    "total100": number | null,   // consistency + project + video, once all three are graded
    "total15": number | null,    // total100 weighted to 15
    "consistency": { "mark", "commits", "activeDays", "backDated": boolean, "remarks" } | null,
    "project": { "teamId", "repo", "description", "techStack",
                 "criteria": [{ "label", "max", "score", "feedback" }],
                 "teamTotal",   // the team's mark; criteria add up to this
                 "total",       // this student's mark; differs only if the instructor overrode it
                 "remarks", "combinedFeedback" } | null,
    "video": { "source": "AD" | "ISD Online",
               "questions": [{ "label", "max", "score" }],
               "total", "questionFeedback", "detailedFeedback" } | null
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

### `GET /api/students/:studentId/marks`
Requires auth, **teacher or admin** role. Read-only staff view of one
student's marks — the same values the student sees on their Marks Portal.
404 if `:studentId` isn't a real student account. Each sheet-backed part
fails on its own: its `*Error` field is set and the other parts still return.

Response `200`: `{ student: { id, name, email, urn, campus }, marks, marksError,
viva, vivaError, majorProject, majorProjectError, breakdowns, breakdownsError }` — `marks` as in
`GET /api/marks/me`, `viva` as in `GET /api/viva/me`, `majorProject` as in
`GET /api/marks/me/major-project`, `breakdowns` as in
`GET /api/marks/me/project-breakdowns` plus `staffRemarks` (the reviewer's
own "Remarks" column) on each project.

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
frequency (Phase 14) and, per project type **per campus**, a submission
deadline — there is no platform-wide default. All are re-read fresh
whenever needed, so a change takes effect immediately without a server
restart.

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
    "lastTeamSync": {
      "ranAt": "...", "rowsProcessed": 5, "teamsCreated": 1, "teamsUpdated": 4,
      "errors": [{ "row": 3, "groupName": "...", "message": "..." }]
    } | null
  },
  "availableFrequencies": ["once_per_week", "twice_per_week", "three_times_per_week"]
}
```

`lastSweep` is `null` until the very first sweep has ever run; `forced`
distinguishes a manual "Sync Now" (`true`) from the externally-triggered
sweep (`false`) — see `POST /api/internal/sync-sweep` below. `lastTeamSync`
is the same kind of purely-informational snapshot for the most recent
"Sync Teams" run (`POST /api/settings/sync-teams` below); `null` until
that has ever been run.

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
— the target student's campus's configured deadlines (see `GET
/api/settings/campus-deadlines` below); a project type left unconfigured
for that campus, or a campus-less student, resolves to `null` (no
deadline shown).

Deadlines are **informational only**: the countdown badge on each project
card reflects them, but no route rejects a submission made after the
deadline has passed.

### `GET /api/settings/campus-deadlines`
Requires auth, **admin or teacher** role. Returns each campus's own
configured deadlines — the null-filled values an admin edits in the
Config page's per-campus table.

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
Requires auth, **admin** role only. Body: `{ deadlines }` — a partial map
keyed by the four `PROJECT_TYPES` strings; a value of `null` clears that
project type's deadline for this campus (no fallback — it simply shows no
deadline). 404 if `:campusId` doesn't exist. 400 for an unparseable date.

Response `200`: `{ campusId, campusName, isActive, deadlines }` — the
updated row, same shape as one entry from `GET
/api/settings/campus-deadlines` above.

### `GET /api/settings/major-project-config`
Requires auth, **any authenticated role** — same rationale/campus-resolution
as `GET /api/settings/deadlines` above (accepts the same optional
`?studentId=` for a teacher/admin viewing a specific student). Resolves
whether Major Project runs as `individual` or `group` for the target
student's campus, with the effective team size range.

Response `200`: `{ config: { mode, teamSize, minTeamSize, maxTeamSize } }`
— `minTeamSize`/`maxTeamSize` are `null` when no override range is set (in
which case exactly `teamSize` members are required).

### `GET /api/settings/major-project-config/table`
Requires auth, **admin or teacher** role. Returns every campus's own
override fields (`null`-filled if unset) — the editable admin table, not
the merged/resolved view above.

Response `200`: `{ majorProjectConfig: [{ campusId, campusName, isActive, mode, teamSize, minTeamSize, maxTeamSize }] }`

### `PUT /api/settings/major-project-config/:campusId`
Requires auth, **admin** role only. Body: partial `{ mode, teamSize,
minTeamSize, maxTeamSize }` — only fields present are changed. 404 if
`:campusId` doesn't exist. 400 if `mode` isn't `individual`/`group`, if any
size isn't a whole number in `1..3` (the sheet has exactly 3 member column
groups, so a team can never require more), or if `minTeamSize` /
`maxTeamSize` / `teamSize` are set together but out of non-decreasing
order.

Response `200`: `{ campusId, campusName, isActive, mode, teamSize, minTeamSize, maxTeamSize }`

### `GET /api/settings/capstone-rubrics`
Requires auth, **any authenticated role** — students need to see the
ASD/ISD/DE rubrics to understand their own marks breakdown.

Response `200`: `{ rubrics: { asd: [component, ...], isd: [component, ...], de: { rdbms: [...], orm: [...], mongodb: [...] } } }`
— each `component` is `{ key, label, maxMarks, order }`, sorted by `order`.

### `POST /api/settings/capstone-rubrics`
Requires auth, **admin** role only. Body: `{ subject, deStack, label,
maxMarks }` — `deStack` (`rdbms`/`orm`/`mongodb`) is required only when
`subject` is `de`. 400 for an invalid `subject`/`deStack` or a missing
`label`. Inserts a matching column into the Group Project MasterSheet's
corresponding tab **before** writing the new rubric component to
`Settings` — a Sheets failure aborts the whole request, so the rubric list
and the sheet's actual columns can never silently drift apart (see
`docs/data-model.md` → Settings).

Response `201`: `{ component: { key, label, maxMarks, order } }` — `key` is
a slugified, timestamp-suffixed id generated from `label`.

### `DELETE /api/settings/capstone-rubrics/:subject/:key`
Requires auth, **admin** role only. Query param `?deStack=` required only
for `subject: "de"`. 400 for an invalid `subject`; 404 if `:key` isn't a
component of that subject's current rubric. Deletes the matching sheet
column the same way the add above inserts one, then removes the component
from `Settings` and strips that key from every existing `CapstoneMark`
record that referenced it (`updateMany`), so no orphaned score survives
under a deleted rubric key.

Response `204`, no body.

### `PUT /api/settings`
Requires auth, **admin** role only. Body: `{ syncFrequency }`, optional.
Must be one of the three enum values (400 otherwise).

Response `200`: `{ settings: { syncFrequency, lastSweep } }`

### `POST /api/settings/sync-now`
Requires auth, **admin** role only. Immediately syncs every project with a
submitted repository, ignoring the configured due-time check (unlike the
externally-triggered sweep below, which only syncs what's actually due
under `syncFrequency`). Does not change `syncFrequency`. Awaits the full
sweep before responding.

Response `200`: `{ settings: { syncFrequency, lastSweep } }`

### `POST /api/settings/sync-teams`
Requires auth, **admin** role only. Manual only — no automatic polling,
since team-roster changes are infrequent/administrative, driven entirely
by an admin editing the Group Project MasterSheet's "Dash" tab and then
clicking this. Reads every row, and for each one with a Group Name: forms
a new `Team` (validating campus consistency, Group-mode configuration, and
member count against the campus's configured team-size range) or updates
an existing one's membership. An `AppError` for one bad row (e.g. an
unregistered URN, a member count outside the campus's allowed range) is
recorded and that row is skipped, not aborting the rest of the run.

Response `200`: `{ summary: { ranAt, rowsProcessed, teamsCreated, teamsUpdated, errors: [{ row, groupName, message }] } }`

### `GET /api/settings/major-project-pending-groups`
Requires auth, **admin or teacher** role. Read-only — scans the sheet for
every Group Name that doesn't have a formed `Team` yet, and reports which
of its listed members already have a registered account, without running
an actual sync. Lets staff see who a not-yet-formed group is waiting on in
one place, instead of only surfacing this via a per-row error during a
full sync.

Response `200`: `{ pendingGroups: [{ groupName, members: [{ name, urn, registered }] }] }`

### `POST /api/settings/sync-capstone-marks`
Requires auth, **admin** role only. Manual only, parallel to Sync Teams
above: pulls whatever a teacher typed directly into the ASD/ISD/DE sheet
tabs back into `CapstoneMark` (a non-blank sheet value wins over what's
already stored, same convention as Sync Teams).

Response `200`: `{ summary: { rowsProcessed, errors: [{ tab, urn, message }] } }`
— non-blank-wins: only sheet cells with an actual value overwrite the
corresponding `CapstoneMark` field, so a blank cell never erases a mark
already entered through the app.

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
