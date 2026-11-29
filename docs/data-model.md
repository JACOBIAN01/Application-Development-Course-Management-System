# Data Model

All models are registered in `server/src/models/index.js` (a barrel file
required by `connectDB()`), which matters because Mongoose builds indexes in
the background — see the "Index initialization" note at the end of this
document.

```text
Campus (admin-managed)
  ↑ (campus ref)
User
  ↓ (student ref)
Project ── (problemStatement snapshot, from Google Sheets)
  │ (project ref)          ↑ (team ref, Major Project + Group mode only)
  ▼                        │
Commit                   Team ── (members ref User; primaryProject ref Project)
                            ↑ (team ref)
                          CapstoneMark (one per team × student × subject)
```

`Settings` is a standalone singleton, unrelated to the above.

## Campus

`server/src/models/Campus.js`

| Field | Type | Notes |
|---|---|---|
| `name` | String | required, unique, trimmed |
| `emailDomain` | String | required, unique, lowercase, trimmed; the domain (no `@`) that auto-assigns a registering student to this campus |
| `isActive` | Boolean | default `true`; soft-delete flag — an inactive campus is excluded from registration matching but its students keep their existing `campus` reference |

Admin-managed reference data (`campusService.js` / `campusController.js`,
routes under `/api/campuses`, admin-only). Not a fixed enum — admins can add
campuses beyond the initial two (seeded by `server/scripts/backfillCampus.js`
as `RU` / `nst.rishihood.edu.in` and `ADYPU` / `adypu.edu.in`).

Editing a campus's `emailDomain` triggers `campusService.reassignStudentCampuses()`,
which re-matches every student's stored email against the current active
campuses and updates `User.campus` where it has changed (including clearing
it if no active campus matches anymore). This does **not** retroactively
touch `Project.problemStatement.campus` on already-selected problem
statements — see below.

A student's `campus` also determines which pair of external sheets
(Marks Portal, Viva Marks) their roster row lives in — see
`docs/integrations.md`'s "Per-campus sheets" section. A campus change via
the student's own self-service email edit (`PUT /api/auth/email`) moves
that roster row to the new campus's sheets, preserving any marks already
entered, rather than duplicating it.

## User

`server/src/models/User.js`

| Field | Type | Notes |
|---|---|---|
| `name` | String | required, trimmed |
| `email` | String | required, unique, lowercase, trimmed |
| `passwordHash` | String \| null | default `null` — **absent for a Google Sign-In-created account**, which authenticates via Google only (`authService.authenticate`/`findOrCreateFromGoogle`); self-service password registration has been removed, so a password now only exists on an account created before that removal, or one an admin/teacher later reset a password onto |
| `googleId` | String | Google's stable account id (the `sub` claim); no schema `default`, so it is genuinely **absent** (not `null`) until the account first signs in with Google — either at creation, or linked onto a pre-existing password account the first time it signs in with Google using the same email (`authService.findOrCreateFromGoogle`) |
| `role` | String enum | `student` \| `teacher` \| `admin`, required. `teacher` is displayed as "Instructor" in the UI (display-only relabel, no schema change) — an account gets this role automatically instead of `student` only when the Google-verified email ends in `@newtonschool.co` (and, where present, the token's `hd` claim matches). Role is decided once, at account creation, and never re-evaluated afterward (e.g. a student editing their own email never changes their role) |
| `urn` | String | trimmed, stored uppercase; mandatory at the registration boundary for every student account (not schema-wide), editable afterward via `PUT /api/auth/urn`; absent for teacher/admin accounts. Also the key `teamRosterService` matches against the Group Project MasterSheet to link a student into a `Team` |
| `campus` | ObjectId ref `Campus` \| null | auto-derived at registration from the student's email domain against active campuses; left `null` if no active campus matches (registration is never rejected for this - see `docs/product-requirements.md` §5a). Also `null` for teacher/admin accounts, which aren't scoped to a campus |
| `vivaMeetLink` | String \| null | staff only: their own Google Meet room, used by every viva slot they hold. Sent to a booked student only inside their join window (§14b) |

**Indexes:** `email` unique (schema-level `unique: true`); `urn` unique but
**sparse** — only enforced among documents where `urn` is actually set, so
teacher/admin accounts (no `urn`) never collide with each other or with a
future student; `googleId` unique but **sparse** the same way, so
password-only accounts (no `googleId`) never collide with each other.

`urn` exists solely to match a student to their row in the Viva Marks Google
Sheet (Phase 12) — the sheet has no email column to join on, only URN.

## Project

`server/src/models/Project.js`

| Field | Type | Notes |
|---|---|---|
| `student` | ObjectId ref `User` | required |
| `type` | String enum | `Major Project` \| `Terminal Application` \| `Desktop Application` \| `Mobile Application` |
| `status` | String enum | `Not Started` \| `Problem Selected` \| `Repository Submitted` \| `In Progress` \| `Completed`; default `Not Started` |
| `problemStatement.sheetId` | String \| null | row identifier in the Problem Statements sheet |
| `problemStatement.title` | String \| null | snapshot at selection time |
| `problemStatement.description` | String \| null | snapshot at selection time |
| `problemStatement.campus` | ObjectId ref `Campus` \| null | snapshot of the selecting student's campus at selection time — frozen, not re-derived if that student's own campus is later reassigned; this is what makes a problem statement exclusive per campus rather than globally |
| `problemStatement.shared` | Boolean | default `false`; snapshot of whether this was an admin-designated "Shared" problem statement (sheet `STATUS` = `Shared`) at selection time — selectable by unlimited students, exempted from the exclusivity index below, restricted to Minor Project types at the selection boundary |
| `problemStatement.selectedAt` | Date \| null | |
| `problemStatement.changedAt` | Date \| null | when the statement was last changed (null if never); informational only — changes are unlimited, throttled by a 24-hour cooldown from `selectedAt` |
| `problemStatement.history` | Array | append-only log of every selection: `{ sheetId, title, selectedBy, selectedByName, selectedAt }`; absent on selections made before the log existed |
| `repository.url` | String \| null | canonical `https://github.com/{owner}/{name}` |
| `repository.owner` | String \| null | |
| `repository.name` | String \| null | |
| `repository.submittedAt` | Date \| null | |
| `repository.changedAt` | Date \| null | null until the student's one allowed change (after the initial submission) has been used; set once, never cleared |
| `aiChatHistoryLink.url` | String \| null | student-submitted link to their AI chat history (e.g. a ChatGPT/Claude share link); validated only as a generic `http`/`https` URL, no platform allowlist |
| `aiChatHistoryLink.submittedAt` | Date \| null | |
| `executable.filename` | String \| null | original filename of the submitted executable (`Desktop Application`/`Mobile Application` only) |
| `executable.contentType` | String \| null | as reported by the upload, not verified beyond the filename extension check |
| `executable.size` | Number \| null | bytes |
| `executable.assetId` | Number \| null | id of the GitHub release asset holding the file (private builds repo, see `fileUploadService`); never exposed to clients |
| `executable.submittedAt` | Date \| null | |
| `buildLink.url` | String \| null | optional link to the build hosted elsewhere, e.g. Google Drive (`Desktop Application`/`Mobile Application` only); validated only as a generic `http`/`https` URL, unlimited resubmission (`projectService.submitBuildLink`) |
| `buildLink.submittedAt` | Date \| null | |
| `submissionLink.url` | String \| null | link to Major Project deliverables, e.g. a Google Drive folder (`Major Project` only); validated only as a generic `http`/`https` URL, unlimited resubmission. For a teamed Major Project only the team's `primaryProject` value is authoritative (one shared link per team, any active member may update it) |
| `submissionLink.submittedAt` | Date \| null | |
| `lastSyncedAt` | Date \| null | last successful/attempted GitHub sync |
| `lastSyncStatus` | String enum \| null | `ok` \| `error` |
| `lastSyncError` | String \| null | message from the last failed sync |
| `team` | ObjectId ref `Team` \| null | `Major Project` only, and only on a campus configured for Group mode (`Settings.majorProjectTeamConfig`) — set once `teamRosterService.syncTeamsFromSheet` links this student into a staff-formed team. While set, this project's own `repository` field is authoritative only if it is also the team's `primaryProject`; otherwise the team's primary project is the real source of truth and this one is left unused for display (see `teamService.resolveDisplayContext`). Always `null` for every Minor Project and for Individual-mode Major Projects |

Every student always has exactly four `Project` documents, one per `type`
(`projectService.ensureStudentProjects`, called at registration and
defensively before every project list read). There is no schema-level "must
have 4" constraint — it's maintained by application logic.

**Problem statement and repository data are snapshotted, not referenced
live.** Google Sheets is the source of truth for problem statement text, but
the dashboard reads the local snapshot so it never depends on a live Sheets
call for a page load.

**Indexes:**
- `(student, type)` unique — a student has exactly one project per type.
- `(problemStatement.sheetId, problemStatement.campus)` unique, **partial**
  (`$type: "string"` filter on `sheetId`, plus `problemStatement.shared` not
  `true`) — a problem statement is exclusive to one project *per campus*
  (the same sheet row may be held by one project in each campus at a time,
  but not twice within the same campus); the partial filter lets the many
  not-yet-selected projects (`sheetId: null`) coexist without colliding on
  the index, and excludes admin-designated "Shared" problem statements
  entirely, since those are meant to be held by unlimited projects at once.
  This compound index is the real,
  authoritative concurrency guard for selection — see
  `projectService.selectProblemStatement`. The Problem Statements Google
  Sheet's own `STATUS`/`URN` columns are a single global cell per row and
  cannot represent "chosen by campus A but not campus B"; they are kept only
  as a best-effort, informational mirror (see `docs/integrations.md`).

**Status derivation:** `status` is never set directly by a single action.
`projectService.deriveStatus` recomputes it from actual state (has a
problem statement? has a repository? has commits?) every time the project is
read or mutated, except that `Completed` is treated as a terminal
administrative state and never downgraded once set (there's no documented
automatic trigger for `Completed`).

**Problem statement:** changes are unlimited, at most one per 24 hours
(429 otherwise), and each is appended to `problemStatement.history`.
Changing it releases the previous sheet row back to
"Not Chosen" (best-effort mirror write).

**Repository: one allowed change per project** — the first submission is
unrestricted; a further change is allowed exactly once (`changedAt` still
null), and rejected with 409 after that. **Changing the repository
permanently deletes this project's captured `Commit` documents** — a
deliberate, explicit product decision (not an oversight) that is an
exception to the "commits are immutable" principle elsewhere in this
document, scoped to the owning student's own one-time choice and done
inside a single MongoDB transaction alongside the repository update, so a
failure can never leave commits deleted without the repository actually
having changed. `lastSyncedAt`/`lastSyncStatus`/`lastSyncError` are also
reset so the new repository syncs fresh from full history.

**AI chat history link has no change restriction:** unlike the problem
statement and repository fields above, `aiChatHistoryLink` is a plain
self-reported link with no external verification and no one-time-change
limit — a student may resubmit it as often as needed
(`projectService.submitAiChatHistoryLink`).

**Executable submission (`Desktop Application`/`Mobile Application` only)
is additional to, not a replacement for, the repository requirement** —
these two project types still need a GitHub repository like every other
type; the executable (`.dmg`/`.apk` respectively) is an extra required
deliverable evaluated separately. The file itself is stored as an asset on one release of a private GitHub
repository (`server/src/services/fileUploadService.js`, configured by
`GITHUB_BUILDS_REPO` / `GITHUB_BUILDS_RELEASE_ID` / `GITHUB_BUILDS_TOKEN`),
not in MongoDB (builds exhausted the database storage quota) and not on
local disk (the deployment target has none). Downloads are proxied through
the backend, so access control is unchanged. Like
`aiChatHistoryLink`, resubmission is unlimited (no `changedAt` lock) — a
student may replace their uploaded file as often as needed before
evaluation (`projectService.submitExecutable`). The expected extension is
validated server-side against `project.type` (`.dmg` for Desktop, `.apk`
for Mobile) — MIME type is recorded but not treated as authoritative, since
browsers/OSes report it inconsistently for these file types. Max upload
size is 50MB, enforced by `multer`.

## Team

`server/src/models/Team.js`

A Major Project team, for campuses configured as "group" mode (see
`Settings.majorProjectTeamConfig` below). Teams are formed entirely by
course staff via the Group Project MasterSheet
(`teamRosterService.syncTeamsFromSheet`) — a team only ever exists already
fully formed (`status: "active"`); there is no student-facing formation
flow.

| Field | Type | Notes |
|---|---|---|
| `groupName` | String \| null | the sheet's Group Name column — the stable natural key a sync run matches against to decide "update this team" vs. "create a new one". `null` only for a team formed under the old (removed) invite/accept flow that predates this field |
| `campus` | ObjectId ref `Campus` | required; all members must share one campus (enforced at sync time) |
| `status` | String enum | `active` \| `dissolved`; default `active` |
| `members` | Array of `{ student, joinedAt, githubUsername }` | `student` is an ObjectId ref `User`; `githubUsername` is student-entered and GitHub-verified, used to attribute individual captured commits to the actual author instead of always crediting the primary member (see `commitSyncService.js`) |
| `primaryProject` | ObjectId ref `Project` \| null | the one member's `Project` document that owns the shared `repository` field and the real `Commit` rows — chosen at team-formation time (the member who already had a repository submission wins, so existing commits are never re-synced or moved); reassigned by `teamService.dissolveTeam` if that member is later removed |
| `dissolvedAt` | Date \| null | |
| `dissolvedReason` | String \| null | |

**The repository and its captured commits are not duplicated per member** —
they live entirely on `primaryProject`. This document only tracks
membership, the sheet's stable Group Name key, and which `Project` is the
source of truth; a non-primary member's dashboard reads through to
`primaryProject` for display (`teamService.resolveDisplayContext`).

**Indexes:**
- `groupName` unique, **partial** (only `active` teams with an actual
  string `groupName` are indexed) — a team predating this field
  (`groupName: null`) is excluded entirely rather than colliding with every
  other null-groupName document.
- `(campus, status)` — supports listing a campus's active teams.

**Dissolution** (`teamService.dissolveTeam`, admin-triggered when a member
is removed from the course or their project is reset): the whole team
dissolves, since composition is staff-managed via the sheet and there is no
supported way for a partial team to keep operating outside it. One
deterministically chosen remaining member inherits the repository and
captured commit history (a one-time re-pointing of `Commit.project`, never
a resync or duplication) if the removed member's own project was
`primaryProject`. An admin can re-form a corrected team by fixing the sheet
row and re-running "Sync Teams".

## CapstoneMark

`server/src/models/CapstoneMark.js`

One document per `(team, student, subject)` — a Group-mode Major Project
(the "capstone") is graded per-student, per-subject (`ASD`, `ISD`, `DE`)
rather than once per team, up to 9 records per team (3 members × 3
subjects). A dedicated collection (rather than nesting under `Team`) lets
each record be written atomically via `findOneAndUpdate`, so an ASD grader
and a DE grader saving around the same time never clobber each other via a
whole-document `Team.save()`.

| Field | Type | Notes |
|---|---|---|
| `team` | ObjectId ref `Team` | required |
| `student` | ObjectId ref `User` | required |
| `subject` | String enum | `asd` \| `isd` \| `de`, required |
| `components` | Map\<rubricKey, Number \| null\> | ASD/ISD only, keyed by that subject's rubric component `key` (see `Settings.asdRubric`/`isdRubric` below); manually entered by the evaluator |
| `final` | Number \| null | ASD/ISD: manually entered by the evaluator, same as any other component. DE: **always server-computed** (`computeDeFinal`, `server/src/utils/computeDeFinal.js`) — never accepted from the client, so it always stays consistent with the visible per-stack sub-scores: the average of the totals of whichever `deStacks` are currently selected |
| `deStacks` | Array of String enum (`rdbms` \| `orm` \| `mongodb`) | DE only — which sub-rubric(s) apply to this student's actual database stack; one, two, or all three may apply |
| `deSubScores.rdbms` / `.orm` / `.mongodb` | Map\<rubricKey, Number \| null\> | DE only, per-selected-stack criterion scores, keyed by `Settings.deRubric.<stack>`'s component `key`s |
| `remarks` | String \| null | free-text evaluator justification, all subjects; optional, editable alongside Final Marks, synced to the sheet's last column |

**Indexes:** `(team, student, subject)` unique — one record per student per
subject per team; `student` (non-unique) — supports the Marks Portal
lookup of a student's own capstone marks across all subjects.

Marks are mirrored (best-effort) to the corresponding ASD/ISD/DE tab of the
Group Project MasterSheet by `capstoneSheetService.js` on every save, and
can also be pulled the other direction via the admin-triggered "Sync
Capstone Marks" action (`POST /api/settings/sync-capstone-marks`) if a
teacher enters marks directly into the sheet.

## Commit

`server/src/models/Commit.js`

| Field | Type | Notes |
|---|---|---|
| `project` | ObjectId ref `Project` | required |
| `student` | ObjectId ref `User` | required; denormalized from `project.student` so a commit is traceable to a student without a join — also what makes a future cross-student aggregation (Phase 17) possible without restructuring |
| `sha` | String | required |
| `message` | String | required |
| `author.name` | String | required |
| `author.email` | String \| null | |
| `committedAt` | Date | required |
| `url` | String | required; GitHub HTML URL |
| `filesChanged` | Number | default 0 |
| `additions` | Number | default 0 |
| `deletions` | Number | default 0 |
| `syncedAt` | Date | required, defaults to now — when *this app* captured the commit |
| `files` | Array of file-change subdocuments | default `[]`; lazily populated, see below |
| `detailFetchedAt` | Date \| null | null = diff not yet fetched; a failed fetch leaves this null so a later request can retry |

File-change subdocument (`_id: false`): `filename`, `status`, `additions`,
`deletions`, `patch` (diff text, truncated to ~20,000 characters).

**Indexes:** `(project, sha)` unique — prevents duplicate commits across
repeated syncs; this is the authoritative uniqueness guarantee (the
application also checks existing SHAs before inserting, but the index is
what actually protects against a race).

**Immutability:** `timestamps: { createdAt: true, updatedAt: false }` —
captured commits are official historical evaluation evidence and are never
updated once written, except to populate `files`/`detailFetchedAt` on first
detail view (additive hydration of already-true historical data, not a
correction). No route or service function edits `message`, `author`,
`committedAt`, or `sha` after creation.

## Settings

`server/src/models/Settings.js`

A singleton document (no explicit `_id` lookup key — the app always
`findOne()`s and upserts against `{}`).

| Field | Type | Notes |
|---|---|---|
| `syncFrequency` | String enum | `once_per_week` \| `twice_per_week` \| `three_times_per_week`; default `once_per_week` |
| `lastSweep.ranAt` | Date \| null | when the most recent sync sweep ran |
| `lastSweep.projectsChecked` | Number | default 0 |
| `lastSweep.synced` | Number | default 0 |
| `lastSweep.failed` | Number | default 0 |
| `lastSweep.forced` | Boolean | default `false`; `true` for an admin-triggered "Sync Now" (Phase 21), `false` for the automatic hourly scheduler |
| `campusDeadlines` | Map\<campusId, `{majorProject, minorProject1, minorProject2, minorProject3}`\> | per-campus submission deadlines; a campus with no entry, or a `null` field within its entry, means no deadline for that project type at that campus |
| `defaultMajorProjectMode` | String enum | `individual` \| `group`; default `individual` — the global default for whether Major Project is a solo submission or a staff-formed `Team`, overridable per campus below |
| `defaultMajorTeamSize` | Number | default `3` — the actual fixed team size `teamRosterService` forms teams at (how many of the Group Project MasterSheet's 3 member column groups must be filled); bounded to 1–3 since the sheet has exactly 3 |
| `defaultMajorTeamMinSize` / `defaultMajorTeamMaxSize` | Number \| null | default `null` — an optional accepted range around `defaultMajorTeamSize` (e.g. "teams of 2 or 3"), kept intentionally uncoupled from it beyond a sanity check at write time (`min ≤ teamSize ≤ max` when more than one is set) |
| `majorProjectTeamConfig` | Map\<campusId, `{mode, teamSize, minTeamSize, maxTeamSize}`\> | per-campus override of the four fields above; a campus with no entry, or a field left `null` within its entry, falls back to the matching `default...` value (`settingsService.resolveMajorProjectConfigForCampus`) |
| `asdRubric` / `isdRubric` | Array of `{key, label, maxMarks, order}` | admin-configured scoring rubric for the ASD/ISD capstone subjects; `key` is a slugified, timestamp-suffixed id generated at creation so re-adding a removed criterion with the same label never collides with old `CapstoneMark` records still keyed by the old `key` |
| `deRubric.rdbms` / `.orm` / `.mongodb` | Array of `{key, label, maxMarks, order}` | same shape as `asdRubric`/`isdRubric` above, one independent rubric per DE database stack |
| `lastTeamSync` | `{ranAt, rowsProcessed, teamsCreated, teamsUpdated, errors}` \| null | purely informational snapshot of the most recent "Sync Teams" run (`POST /api/settings/sync-teams`); `errors` is a per-row list of `{row, groupName, message}` for rows that failed validation without aborting the rest of the run |

**Adding/removing a capstone rubric component is not best-effort towards
Google Sheets, unlike most other sheet mirrors in this app.** Editing a
rubric also restructures the corresponding tab's columns in the Group
Project MasterSheet, so `settingsService.addCapstoneRubricComponent`/
`removeCapstoneRubricComponent` perform the Sheets column insert/delete
*before* the matching `Settings` write, and let a Sheets failure abort the
whole operation — so the rubric list here and the sheet's actual column
layout can never silently drift apart. Removing a component also strips
that key from every existing `CapstoneMark.components`/`deSubScores` entry
via `updateMany`, so no orphaned score survives under a deleted rubric key.

`syncFrequency` is read by `syncScheduler.getSyncIntervalMs()` on every
hourly sweep and written via the admin-only `PUT /api/settings` endpoint
(Phase 14). `lastSweep` is a purely informational snapshot — written by
`runSyncSweep()` itself every time it runs, whether from the automatic
scheduler or `POST /api/settings/sync-now` (Phase 21) — and is never used
to decide when the next sweep runs.

**`campusDeadlines` is one value per project type per campus** — there is
no platform-wide default; a campus with no entry, or one whose entry
leaves a given project type `null`, simply has no deadline for that type.
Deadlines are informational only: the countdown badge on each project
card reflects it, but no route rejects a late submission. Campuses are
admin-managed and open-ended (see `Campus` above) — unlike the fixed 4
`PROJECT_TYPES`, this is modeled as a Mongoose `Map` keyed by campus `_id`
(as a string) rather than named fields, since a new campus can be created
at any time. Field names (`majorProject`, `minorProject1`, ...) within
each entry are an internal-only mapping; `settingsService.toPublicDeadlines`
translates to and from the actual `PROJECT_TYPES` string values at the
API boundary, so clients never need to know this schema's internal
naming. Resolution (`settingsService.resolveDeadlinesForCampus`) simply
reads the named campus's entry (or returns all-null if there is none, or
no campus was given at all — e.g. a campus-less student).

`GET /api/settings/deadlines?studentId=<id>` resolves against the named
student's own campus rather than the caller's (used when a teacher/admin
views a specific student's project — resolving against the *viewer's* own
campus, which a teacher/admin typically doesn't have, would be wrong).
Without `studentId`, resolution uses `req.user.campus` directly (the
caller's own). A student may only pass their own id; teachers/admins may
pass any student's id.

Managed via a small admin table: `GET /api/settings/campus-deadlines`
(admin+teacher) returns each campus's own deadline fields (not the
resolved view — this is what the editable table shows), `PUT
/api/settings/campus-deadlines/:campusId` (admin-only) writes one
campus's deadlines via a partial-update-by-dotted-path pattern (only
project types present in the request body are touched).

## Viva scheduling (§14b)

All four are application-owned. Viva **marks** are not stored here — they
live only in the Viva Marks sheet; `VivaMarkLog` is just the audit trail.

### VivaSlot — `server/src/models/VivaSlot.js`

| Field | Type | Notes |
|---|---|---|
| `instructor` | ObjectId ref `User` | whose Meet room / agenda |
| `campus` | ObjectId ref `Campus` | only this campus's students can book it |
| `startAt` | Date | start of the IST hour (10:00–20:00) |
| `createdBy` | ObjectId ref `User` | differs from `instructor` when an admin released it |
| `revision` | Number | bumped inside booking transactions so a booking and a concurrent slot delete conflict |

**Indexes:** `{ instructor, startAt }` unique; `{ campus, startAt }`.
Seats are not stored on the slot — 4 seats of 15 minutes are implied.

### VivaBooking — `server/src/models/VivaBooking.js`

| Field | Type | Notes |
|---|---|---|
| `slot`, `student` | ObjectId refs | |
| `seatIndex` | Number 0–3 | |
| `startAt` | Date | `slot.startAt + seatIndex × 15 min` |
| `status` | `active` \| `cancelled` | cancelled bookings are kept so the student can be shown a notice |
| `attendance` | `present` \| `absent` \| null | |
| `joinOverrideUntil` | Date \| null | staff "Reopen Join" |
| `rescheduledFrom`, `changedBy`, `changedAt`, `cancelReason`, `noticeDismissedAt` | | what changed, for the student's notice |

**Indexes:** partial unique `{ student }` and partial unique
`{ slot, seatIndex }`, both only where `status: "active"` — the DB-level
guarantee of one active booking per student and one student per seat.

### VivaEligibility — `server/src/models/VivaEligibility.js`

`{ student (unique), addedBy, revision }` — who may book. `revision` is
bumped by booking transactions so a concurrent removal conflicts.

### VivaMarkLog — `server/src/models/VivaMarkLog.js`

`{ student, urn, campus, oldValue, newValue, changedBy }` with timestamps,
one entry per viva mark written through the app.

## Index initialization

Mongoose builds indexes **in the background** by default, so a write can
race ahead of an index that hasn't finished building yet — this was found
empirically in Phase 2 (a duplicate `(student, type)` project insert briefly
succeeded when it shouldn't have). `server/src/config/db.js` fixes this by
awaiting `Model.init()` for every model registered in
`server/src/models/index.js` before the server starts listening, guaranteeing
every uniqueness constraint above is active before the app serves its first
request.
