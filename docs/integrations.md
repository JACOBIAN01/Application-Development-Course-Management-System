# External Integrations

Two external services: **GitHub** (repository/commit data) and **Google
Sheets** (problem statements, viva marks, marks portal). Both are
accessed exclusively from backend services — the frontend never holds
credentials for either.

```text
Application Logic (services/controllers)
       ↓
Integration Service (githubService.js / googleSheetsClient.js)
       ↓
External API
```

Password resets do not use an external service — see Phase 26 in
`docs/phases.md` (an admin generates and relays a new password
directly; an emailed-reset-link design was considered and abandoned
because it required a custom domain verified with an email provider,
which isn't available here).

## GitHub

**Service:** `server/src/services/githubService.js`
**Config:** `GITHUB_TOKEN` (PAT), `GITHUB_API_URL` (optional override,
defaults to `https://api.github.com`)

### Functions

- **`parseRepositoryUrl(url)`** — validates `https://github.com/{owner}/{repo}`
  (optionally with a trailing `.git`/slash), returns `{ owner, name, url }`
  with a canonicalized URL. Throws a 400 `AppError` for anything else. A
  syntactically valid URL is not assumed to be a real repository — see
  `verifyRepository` below.
- **`verifyRepository(owner, name)`** — calls `GET /repos/{owner}/{name}`.
  404 → "Repository not found"; any other non-OK response → 502. Called
  once, at repository-submission time
  (`projectService.submitRepository`), not on every sync.
- **`listCommitsSince(owner, name, since)`** — calls
  `GET /repos/{owner}/{name}/commits`, paginated via the response `Link`
  header (`rel="next"`), newest-first from GitHub but consumed in full.
  `since` is accepted and, if provided, narrows the request to commits
  after that date — but `commitSyncService` always omits it and fetches
  full history on every sync; see "Full history, not `since`-narrowed, on
  every sync" below for why an incremental date cursor is unsafe here. A
  409 response (empty repository, no commits yet) is treated as "no
  commits" rather than an error.
- **`getCommitDetail(owner, name, sha)`** — calls
  `GET /repos/{owner}/{name}/commits/{sha}` for per-commit stats and file
  diffs, which the list endpoint doesn't include. Used twice: once
  opportunistically per new commit during sync (to populate
  `additions`/`deletions`/`filesChanged` immediately), and again lazily on
  first commit-detail view to fetch and cache the actual file patches
  (`commitSyncService.hydrateCommitDetail`).

All three network calls go through a shared `githubRequest(path)` helper
with an 8-second timeout (`AbortSignal.timeout`) and a bearer token header;
a network failure (timeout, DNS, connection refused) is converted to a 502
`AppError` rather than propagating a raw fetch error.

### Synchronization

**Service:** `server/src/services/commitSyncService.js`,
**Sweep logic:** `server/src/services/syncScheduler.js` (no in-process
timer despite the filename — see "Trigger" below)

```text
External trigger (GitHub Actions scheduled workflow) → POST /api/internal/sync-sweep
       ↓
runSyncSweep(): find projects with a submitted repository where
lastSyncedAt is null or older than the configured frequency
       ↓
per due project → syncProjectCommits(project)
       ↓
listCommitsSince(owner, name) — full history, every time (Phase 24)
       ↓
drop entries already stored (existing-SHA check)
       ↓
insertMany(new commits, { ordered: false })
       ↓
update project.lastSyncedAt / lastSyncStatus / lastSyncError
```

**Trigger (Phase 22):** this used to be woken hourly by an in-process
`setInterval`, but that isn't reliable on hosting where the server can
spin down when idle (e.g. Render's free tier) — the timer just doesn't
run while the process is asleep. It's now triggered externally instead:
`POST /api/internal/sync-sweep`, called on a schedule by a GitHub Actions
scheduled workflow (`.github/workflows/sync-sweep.yml`) running a `curl`
command — chosen over a Render Cron Job because GitHub Actions has free
scheduled minutes for this workload, while Render Cron Jobs have no free
tier at all (billed per minute run). Authenticated by a shared secret
(`X-Sync-Secret` header checked against
`SYNC_TRIGGER_SECRET`, timing-safe comparison, fails closed — 503 — if the
secret isn't configured, since there's no logged-in user to authenticate
in a server-to-server call). The admin's manual "Sync Now"
(`POST /api/settings/sync-now`, Phase 21) calls the same `runSyncSweep()`
with `force: true`, bypassing the due-time check entirely — a separate,
on-demand override.

- **Idempotent by design:** re-running a sync for a project that has
  nothing new simply inserts zero documents. Two safety nets against
  duplicates: an application-level "do we already have this SHA" filter,
  and the MongoDB compound unique index `(project, sha)` on `Commit` — the
  index is the authoritative guarantee if two syncs ever raced.
- **Full history, not `since`-narrowed, on every sync (Phase 24 — a
  confirmed data-integrity bug fix):** the original design passed
  `project.lastSyncedAt` as GitHub's `since` filter, which matches each
  commit's own *author date* — not when it was actually pushed. This
  workflow routinely commits locally well before pushing, so a commit
  authored before a sync ran but pushed afterward would be silently and
  **permanently** excluded from every future sync — once the cursor sits
  past that commit's date, `since` can never return it again. Confirmed
  live: a real project was missing 11 real commits this way, found by
  diffing GitHub's actual commit list against what was captured. The fix
  removes `since` from the fetch entirely and leans entirely on the
  existing-SHA check above, which was already correct and sufficient on
  its own. `project.lastSyncedAt` is still updated after every sync, but
  purely for the due-time check and the "last synced" UI display now,
  never as a fetch cursor. Cost: a full paginated commit-list fetch
  instead of an incremental one on every sync — for repos this size,
  trivially cheap against GitHub's rate limits; per-commit detail fetches
  are unaffected, since those already only ever ran for genuinely new
  commits.
- **Partial-failure handling:** `insertMany` with `ordered: false` continues
  past individual document failures and throws a summary error at the end.
  If every failure in that summary is a duplicate-key error (code `11000`),
  the sync is still reported as fully successful — only genuinely new
  commits needed to land, and they did. Any other kind of failure still
  throws.
- **Isolation:** one project's GitHub failure (rate limit, deleted repo,
  network error) is caught per-project inside the sweep loop and logged; it
  never stops the rest of the sweep or crashes the app. The failing
  project's `lastSyncStatus` is set to `"error"` with `lastSyncError`
  holding a message, surfaced to the owning student and to teachers/admins
  viewing that project.
- **Sync frequency** is one of `once_per_week` / `twice_per_week` /
  `three_times_per_week`, stored in the `Settings` singleton and configurable
  by admins only (`PUT /api/settings`, Phase 14). `runSyncSweep()` reads it
  fresh on every call, so a change takes effect on the next external
  trigger — no restart needed, and students cannot influence it from the
  frontend.
- **Rate limits:** not proactively tracked or backed off — the design
  minimizes calls instead (at-most-as-often-as-the-external-trigger sweeps,
  lazy per-file diff fetching) rather than adding retry/backoff complexity
  for a case that hasn't been a problem in practice, even with full-history
  fetches on every sync.

### Historical integrity

Once a `Commit` document is written, no code path ever updates `message`,
`author`, `committedAt`, or `sha` — the schema itself has no `updatedAt`
(`timestamps: { createdAt: true, updatedAt: false }`). The only field ever
written after creation is `files`/`detailFetchedAt`, and only once, the
first time a commit's detail is viewed — this is additive hydration of
already-true data, not a correction, and is exactly why the diff is fetched
lazily and cached forever rather than re-fetched: it must remain available
even if the source GitHub repository is later force-pushed, made private,
or deleted.

## Google Sheets

**Low-level client:** `server/src/services/googleSheetsClient.js`
**Config:** `GOOGLE_SHEETS_CLIENT_EMAIL`, `GOOGLE_SHEETS_PRIVATE_KEY` (a
service account), `GOOGLE_SHEETS_PROBLEM_STATEMENTS_ID` for Problem
Statements, plus one spreadsheet ID **per campus** for Marks Portal and
Viva Marks (`GOOGLE_SHEETS_MARKS_PORTAL_ID_ADYPU`,
`GOOGLE_SHEETS_MARKS_PORTAL_ID_RU`, `GOOGLE_SHEETS_VIVA_MARKS_ID_ADYPU`,
`GOOGLE_SHEETS_VIVA_MARKS_ID_RU`) — see "Per-campus sheets" below.

`getSheetsClient()` builds a single cached `google.auth.JWT` client
(googleapis v10 object-form constructor: `new google.auth.JWT({ email, key,
scopes })`) with the `spreadsheets` scope, reused across calls. Two generic
functions sit on top, both taking `spreadsheetId` explicitly (there are two
separate sheets, so nothing is hardcoded to one ID):

- **`readRange(spreadsheetId, range)`** → `spreadsheets.values.get`, returns
  `values` (empty array if the range is empty).
- **`updateRange(spreadsheetId, range, values)`** → `spreadsheets.values.update`
  with `valueInputOption: "RAW"`.

**Throttling and retry (all four functions, all three sheets):** Google
enforces separate per-minute quotas for reads and writes. All calls are
routed through one of two in-process `RateLimiter` queues (one for reads,
one for writes; 50/minute each, conservative relative to Google's default
60/minute-per-user), which release one call every `60000ms / maxPerMinute`
regardless of how many arrive at once - the actual mechanism that keeps a
burst (several registrations at once, a backfill script) under quota,
rather than reacting after the fact. Each call is additionally wrapped in
`withRetry`, which retries a retryable failure (HTTP 429/503, or a "quota
exceeded" message) up to 4 times with exponential backoff and jitter
before giving up. This was added after a real incident: a bulk backfill
script hit the write quota mid-run, and because every write in this file
is already best-effort (caught and logged, never thrown to the caller —
see "Failure handling" below), the dropped writes failed completely
silently until someone noticed a sheet was missing rows.

### Per-campus sheets (Marks Portal, Viva Marks)

Both sheets are split **one spreadsheet per campus** rather than one
shared spreadsheet for every student — a student only ever appears in
their own campus's pair of sheets, never in another campus's. The
spreadsheet id for a given campus and sheet type is resolved by
`server/src/config/sheetsConfig.js`'s `getSpreadsheetId(envPrefix,
campusName)`, which looks up `` `${envPrefix}_${campusName.toUpperCase()}` ``
(e.g. `GOOGLE_SHEETS_MARKS_PORTAL_ID_ADYPU`) — no campus list is
hardcoded, so a new `Campus` document just needs a matching env var pair.

Every exported function on `marksPortalService`/`vivaService` takes a
`campusName` (resolved by the caller from `campusService.getCampusNameById
(student.campus)`, since call sites only ever have the campus id, not its
name). No campus name, or no configured env var for it, makes every write
a silent no-op and every read return the same "not evaluated" empty shape
as a missing URN — a student without a matching campus is never uploaded
to any sheet at all, by design.

**Moving a student between campuses (self-service email edit,
`authController.updateEmail`):** since marks/viva scores are only ever
entered directly into a sheet by faculty and never stored in MongoDB,
they can't be recovered if a row is dropped — so a campus change reads
the student's full existing row (if any) before clearing it, and carries
every column over into the new campus's sheet with just
URN/NAME(/EMAIL) refreshed (`moveRosterRow` on both services). An email
edit that doesn't change campus instead just updates the EMAIL cell in
place (`marksPortalService.updateEmailForUrn`) without touching marks or
repo-link columns at all.

### Problem Statements

**Service:** `server/src/services/problemStatementService.js`
**Sheet:** `'Problem Statements'!A2:E` — columns: PS number, title,
description, status (`Chosen` / `Not Chosen`), URN of the student who chose
it.

- **`readAll()`** — reads all rows, filters out malformed rows (no PS
  number or title). Backs `GET /api/problem-statements`, composed with a
  per-campus "already taken" check (see below) to build the actual
  available list.
- **`findBySheetId(sheetId)`** — 404 `AppError` if not found. Used when a
  student selects a problem statement, to fetch the authoritative
  title/description to snapshot onto their `Project`.
- **`markChosen(problemStatement, studentIdentifier)`** — writes `Chosen`
  and the student's email back into that row's status/URN columns. This is
  a **best-effort mirror**: by the time this runs, the student's selection
  is already the authoritative record in MongoDB (protected by the
  compound partial-unique-index concurrency guard — see
  `docs/data-model.md`), so a Sheets write failure here is logged and
  swallowed rather than failing the student's request.
- **Exclusivity decision:** problem statements are exclusive **per
  campus** (one student per campus per statement, not one student
  platform-wide) — see `docs/data-model.md`'s `Project` index. The
  choice is still written back to the Sheet, an explicit product decision
  made via `AskUserQuestion` during Phase 7, before multi-campus support
  existed.
- **Known limitation:** the Sheet's `status`/URN columns are a single
  global cell per row. With per-campus exclusivity, two different
  campuses can legitimately hold the same problem statement at once, but
  that cell can only ever reflect whichever campus's student most
  recently selected or released it. This is why `status` is no longer used
  to decide availability (that's computed from MongoDB per campus instead)
  — it remains purely informational, last-writer-wins, for anyone glancing
  at the Sheet directly.

### Viva Marks

**Service:** `server/src/services/vivaService.js`
**Sheet (per campus):** `'Viva Marks'!A2:D` — columns: URN, name, viva1,
viva2. **Separate spreadsheets** from Problem Statements and from Marks
Portal, one per campus (see "Per-campus sheets" above), keyed by student
URN (there's no email column to join on in this sheet).

- **`getVivaMarks(urn, campusName)`** — a student with no `urn` set, no
  matching campus, or one not found in the sheet, simply returns
  `{ viva1: null, viva2: null }` — this is not an error condition; "Not
  Evaluated" is a **display** concern handled by the frontend
  (`formatMark` in `MarksPortalPage.jsx`, which fetches this alongside the
  Marks Portal sheet's project marks and displays both together, one card
  per component — there's no separate dashboard card for viva marks any
  more), not something the backend needs to represent specially.
- **`ensureRosterRow({ urn, name, campusName })`** — called from
  `authService.registerUser` for every new student **with a URN and a
  matching campus**, same best-effort/idempotent convention as the Marks
  Portal roster row below (appends only if no row exists yet for that URN
  in that campus's sheet; never fails registration if the write fails).
  Only URN and name are written - `viva1`/`viva2` are left blank for
  faculty to fill in later.
- **`clearRosterRow(urn, campusName)`** — admin cleanup counterpart
  (student removal), blanks the row via `clearRange` rather than deleting
  it (an actual deletion would shift every row below it).
- **`moveRosterRow({ urn, name, fromCampusName, toCampusName })`** — used
  when a student's campus changes via self-service email edit; see
  "Per-campus sheets" above.
- Beyond roster-creation/movement, marks themselves are **read-only**
  through the application — there is no endpoint, for any role, that
  writes viva scores to this sheet. Students cannot modify their own
  marks by any path.
- **URN as the join key** was a deliberate decision (via `AskUserQuestion`
  in Phase 12): the viva sheet has no email column, so a `urn` field was
  added to `User`, required at student registration, to bridge identity
  between the app's accounts and this sheet's rows.

### Marks Portal (Phase 23)

**Service:** `server/src/services/marksPortalService.js`
**Sheet (per campus):** `'Sheet1'!A2:N` — columns: URN, name, email, 4
repo links (major/terminal/desktop/mobile), 4 project marks, 2 columns the
app never writes/reads (labeled "Viva 1/2 Marks" on the live sheet for
faculty's own reference — the dedicated Viva Marks sheet above remains
the sole authoritative viva source, never combined into one total here),
total marks. **Separate spreadsheets** from Problem Statements and Viva
Marks, one per campus (see "Per-campus sheets" above), also keyed by URN.

Unlike Viva Marks and Problem Statements, this one is also **written to**
by normal application flows in more places, not just a roster-creation
mirror:

- **`ensureRosterRow({ urn, name, email, campusName })`** — called from
  `authService.registerUser` for every new student **with a URN and a
  matching campus** (URN-less or campus-less students have no key/no
  sheet to write a row against, same reasoning as Viva Marks). Best-effort
  and idempotent: appends a new row only if one doesn't already exist for
  that URN in that campus's sheet; never fails registration if the Sheets
  write fails.
- **`updateRepositoryLink({ urn, name, email, projectType, repoUrl,
  campusName })`** — called from `projectService.submitRepository` on
  every submission *and* on the one-time repository change (Phase 19).
  **Self-healing:** if no row exists yet for that URN (a prior
  registration-time write failed, or the account predates this sheet), it
  creates one first via `ensureRosterRow` rather than silently dropping
  the repo link.
- **`getMarksForUrn(urn, campusName)`** — read-only, backs
  `GET /api/marks/me`. Same "no URN/no campus/not listed → nulls, not an
  error" convention as Viva Marks. `total` is read verbatim from the
  sheet's own TOTAL MARKS column, never recomputed from the other four —
  the sheet is the authoritative record.
- **`clearRepositoryLink({ urn, projectType, campusName })`** and
  **`clearRosterRow(urn, campusName)`** (Phase 25) — admin cleanup
  counterparts to the two write functions above, used by the admin-only
  "Clear Repository"/"Reset Project"/"Remove Student" actions. Both blank
  cells via `googleSheetsClient.clearRange` (a `values.clear` call)
  rather than deleting the row outright — an actual row deletion would
  shift every row below it, risking a race with any concurrent
  read/write against row numbers found moments earlier. Same best-effort,
  never-throws convention as the writes above.
- **`updateEmailForUrn(urn, email, campusName)`** and **`moveRosterRow({
  urn, name, email, fromCampusName, toCampusName })`** — used by
  `authController.updateEmail` for a self-service email correction; see
  "Per-campus sheets" above.

**A hard-won range-formatting lesson, verified live against the real
sheet:** Google's `values.append` API aligns new row data against the
*shape* of existing rows within the given range — if the range is wider
than the values array being appended (e.g. a 14-column range for a
3-value row), it can misplace the values into the wrong columns entirely
(confirmed: a URN ended up in the TOTAL MARKS column). The fix is for the
range passed to `append` to match the width of what's actually being
written (`'Sheet1'!A:C` for a 3-column append), not the sheet's full
width — unlike `read`/`update`, which both worked correctly with wider or
even unqualified ranges. Every range in this service is also explicitly
sheet-name-qualified (`'Sheet1'!...`), matching the other two sheet
integrations, after confirming an unqualified range specifically breaks
`append`'s table-detection.

### Failure handling (all three sheets)

Any Sheets API failure while reading is converted to a 502 `AppError`
("Unable to load ... right now. Please try again.") rather than exposing a
raw Google API error. A Sheets *write* failure (the problem-statement
mark-chosen mirror, or the Marks Portal roster/repo-link writes) is
caught, logged, and does not fail the caller's request — MongoDB is the
authoritative record for what actually happened; these sheets are a
best-effort mirror or supplementary display source, never the source of
truth for whether the caller's real action succeeded.

## Credentials

All of the above — `GITHUB_TOKEN`, `GOOGLE_SHEETS_CLIENT_EMAIL`,
`GOOGLE_SHEETS_PRIVATE_KEY` — live only in `server/.env` (gitignored,
never committed) with empty placeholders in `server/.env.example`. None
of these values are ever sent to the frontend, logged, or returned in
an API response.
