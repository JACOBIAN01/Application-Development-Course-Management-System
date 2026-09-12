# AI-Driven Rubric Evaluation (Claude evaluates projects)

## Context

Not a manual marks-entry UI — the ask is for **Claude itself to grade**
each project (individual and team/group) against the admin-configured
rubric, fully automatically, with every deduction carrying a written
reason. A teacher/admin only clicks "Evaluate with Claude"; nothing is
manually re-typed. This is a new external integration (Anthropic API), on
the same footing as the existing GitHub and Google Sheets integrations, so
it gets the same treatment: an isolated backend service module,
credentials only on the server, validated output, safe error handling, and
an audit trail — never a live teacher-editable number with no evidence
behind it.

Scope, per discussion: all four project types (Major/Terminal/Desktop/
Mobile) individually, plus team Major Project. Viva stays out of scope
(unchanged, Sheet-only). Rubric shape stays unweighted components with
`maxMarks`, matching the existing `Team.marks`/`majorProjectRubric`
pattern. Trigger is on-demand only (no auto-run on sync). Evaluation input
is the current repo snapshot plus the already-captured commit history.
Output is fully automatic — no teacher approval gate — but every
component's score carries a mandatory written remark, and the pipeline
fails closed (no marks written) rather than silently accepting an invalid
or unjustified result.

## Data model changes

**`server/src/models/Project.js`** — add, same Map shape as `Team.marks`:
```js
marks: {
  components: { type: Map, of: { type: Number, default: null }, default: () => new Map() },
  final: { type: Number, default: null },
}
```

**`server/src/models/Settings.js`** — generalize `majorProjectRubric` into
`projectRubrics: Map<projectType, [{key, label, maxMarks, order}]>`, same
Map-keyed-by-string convention as `campusDeadlines`/`majorProjectTeamConfig`.
One-time migration script (style of `backfillCampus.js`) seeds
`projectRubrics.get("Major Project")` from the existing `majorProjectRubric`
array so team and individual Major Project share one configured rubric.
`settingsService.getMajorProjectRubric`/`add`/`removeMajorProjectRubricComponent`
generalize to `getRubric(projectType)`/`addRubricComponent`/`removeRubricComponent`;
`teamService.js`/`teamRosterService.js` update their two call sites to pass
`PROJECT_TYPES.MAJOR_PROJECT` explicitly.

**New `server/src/models/Evaluation.js`** — the audit trail. Every
"Evaluate with Claude" run appends one immutable record; it is never
edited, only created (same treatment as `Commit` — official evidence).
Current `project.marks`/`team.marks` always reflect the *latest*
evaluation's output, but every run is kept:
```js
{
  subjectType: "project" | "team",
  subject: ObjectId,              // ref Project or Team
  projectType: String,            // denormalized, for the rubric snapshot below
  rubricSnapshot: [{ key, label, maxMarks, order }], // rubric AS CONFIGURED at eval time
  components: [{ key, score: Number, remarks: String }],
  final: Number,
  overallSummary: String,
  repoRef: { sha: String, fetchedAt: Date },
  triggeredBy: ObjectId,           // ref User (admin/teacher)
  model: String,                   // e.g. "claude-opus-5"
  usage: { inputTokens: Number, outputTokens: Number },
  status: "succeeded" | "failed",
  errorMessage: String | null,     // safe message only, on failure
}
```
Indexed on `(subjectType, subject, createdAt)` for history listing.
`rubricSnapshot` matters because rubric components can change later —
without it, an old evaluation's `key`s would become unexplainable.

## GitHub repo snapshot (new capability)

`githubService.js` currently only lists commits and commit detail. Add:
- `getTree(owner, name, ref)` — `GET /repos/{owner}/{name}/git/trees/{ref}?recursive=1`,
  **one API call**, returns the full file list with blob SHAs and sizes.
- Filter the tree in code: exclude `node_modules/`, `dist/`, `build/`,
  `.git/`, vendored/lock files, images/binaries/fonts; keep source files
  (by extension allowlist) and top-level config (`package.json`, etc.);
  rank by a simple heuristic (source directories first, smaller files
  first) and cap at a fixed file count (~60) and cumulative byte budget
  (~300KB) — a hard, explicit cap, not an unbounded fetch, so a huge repo
  degrades to "evaluated on a representative subset" rather than blowing
  the context window or the GitHub rate limit.
- `getBlobContent(owner, name, sha)` — `GET /repos/{owner}/{name}/git/blobs/{sha}`
  (base64), fetched only for the capped, filtered file set above (bounded
  number of calls, well inside GitHub's rate limit for an on-demand,
  teacher-triggered action).

This reuses the same `githubRequest` helper (timeout, auth, error mapping)
already in the file — no new GitHub auth pattern.

## Claude evaluation pipeline (core)

**New dependency**: `@anthropic-ai/sdk` (official SDK — required, this
literally is the feature) and `zod` (for `zodOutputFormat`, the SDK's
recommended structured-output path). New env var `ANTHROPIC_API_KEY`
(server-only, added to `.env.example` as a placeholder, never sent to the
frontend — same treatment as `GITHUB_TOKEN`).

**New `server/src/services/evaluationService.js`** (the integration
module — mirrors `githubService`/`marksPortalService`'s isolation from
business logic):

1. **Gather** — rubric for `project.type` (reject with a clear error if
   empty: "Configure a rubric before evaluating."), the project's
   `problemStatement` snapshot, the filtered repo snapshot (above), and
   commit history from the already-captured `Commit` docs (message,
   author, date, additions/deletions, and hydrated file patches where
   available — this data already exists, no re-fetch needed) — capped
   similarly if the commit count is large (e.g. most recent N plus
   aggregate stats for the rest).
2. **Schema** (Zod): `components: [{ key: string, score: number, remarks: string().min(1) }]`,
   `overallSummary: string().min(1)`. Every component carries a remark
   unconditionally (a superset of "deductions need a reason" — simpler to
   validate, and strictly stronger evidence for audit than only explaining
   deductions).
3. **Call** `client.messages.parse()` with `output_config.format:
   zodOutputFormat(schema)`, model `claude-opus-5`, adaptive thinking,
   `output_config.effort: "high"` (code-review/grading is exactly the kind
   of reasoning task effort helps most on). System prompt states the
   grading policy explicitly: grade only against the given rubric
   components, cite specific evidence (a file, a commit, a behavior) for
   every point deducted, never award marks not evidenced by the given
   snapshot/history, and stay within `[0, maxMarks]` per component.
4. **Validate in code** (the schema can't know `maxMarks` per key, since
   the rubric is dynamic): response must contain exactly the rubric's
   keys (no missing/extra), every `score` within `[0, component.maxMarks]`,
   every `remarks` non-empty. **On failure, re-prompt once** with the
   specific validation error appended, asking Claude to correct only the
   invalid field(s). **If still invalid, fail closed** — return an error,
   write nothing, log a `status: "failed"` `Evaluation` record with a safe
   `errorMessage`. This is the "highly precise" guarantee: no partial or
   unjustified marks are ever persisted.
5. **On success** — compute `final = sum(scores)`, write `project.marks`
   (or `team.marks`) to the new totals, create the `Evaluation` audit
   record (status `"succeeded"`), and mirror `final` to the Marks Portal
   sheet's per-type column via a new `marksPortalService.updateMarksColumn`
   (same best-effort, never-throws convention as `updateRepositoryLink`).

**Failure handling**: Anthropic API errors (timeout, rate limit, auth,
malformed response) map to a safe `AppError` ("Unable to complete
evaluation. Please try again.") — never expose raw SDK errors, prompts, or
the API key. One safe retry only for transient errors (timeout/5xx/429,
matching the SDK's own retry semantics) — never retry a validation failure
into a different, unaudited answer.

**Testability**: wrap the Anthropic client construction in a small
`server/src/services/anthropicClient.js` (mirrors the existing
`googleSheetsClient.js` abstraction) so tests can mock it without live
credentials, per the "don't depend on live credentials" testing rule.

## Backend routes

- `PUT /api/settings/project-rubrics/:projectType` (+ existing GET) —
  admin-only, generalized from the current Major-Project-only rubric
  endpoints.
- `POST /api/projects/:projectId/evaluate` — `requireAuth`, `requireRole(ADMIN, TEACHER)`,
  `loadProject` (no `requireProjectOwner` — evaluating is an evaluator
  action, same reasoning already documented on the team marks route).
- `GET /api/projects/:projectId/evaluations` — history list, `loadProject`
  + `requireProjectAccess` (owner can see their own history read-only,
  staff can see any).
- `POST /api/teams/:teamId/evaluate` — `requireRole(ADMIN, TEACHER)`, `loadTeam`.
- `GET /api/teams/:teamId/evaluations` — `loadTeam` + `requireTeamViewAccess`.

A small cooldown (e.g. reject a re-run within 60s of the last one on the
same subject) prevents accidental double-clicks from burning API calls —
a narrow safety net, not a queueing system.

## Frontend changes

- `ProjectDetailPage.jsx` (and the team-marks equivalent): replace the
  manual marks-entry form with an "Evaluate with Claude" button (ADMIN/
  TEACHER only) that shows a loading state while the call runs, then
  renders the rubric breakdown — each component's score/`maxMarks` and its
  remark — plus the overall summary. No manual number-entry UI remains for
  the in-scope project types.
- Add a compact evaluation history list (from the new `GET .../evaluations`
  endpoint) so staff can see prior runs and why a score changed between
  them — reuses existing table/card patterns, no new visual language.
- `SettingsPage.jsx`: generalize the rubric manager to a per-project-type
  selector, unchanged interaction pattern.
- `client/src/utils/marks.js`: unaffected — still reads flat per-type totals.

## Documentation & rules updates

- `docs/product-requirements.md` §14a: describe the Claude-evaluated
  pipeline (rubric → automatic scoring with remarks → sheet mirror),
  replacing the "teacher enters in the Sheet" description for the four
  project types in scope. Viva (§14) stays as documented.
- `docs/data-model.md`: add `Team` (still missing today), `Evaluation`,
  `Project.marks`, and `Settings.projectRubrics`.
- `.claude/rules/integrations.md` §1 ("Supported Integrations"): add Claude
  (Anthropic API) alongside GitHub and Google Sheets — this rules file
  currently only lists two, and this feature makes it a third real
  external dependency with its own credential/timeout/error-isolation
  requirements, same as the other two.

## Out of scope (explicit)

- Viva 1/Viva 2 — unchanged, Sheet-only.
- Any manual override of an AI-assigned score in this pass — a mistake is
  corrected by re-running evaluation (e.g. after fixing the rubric), not by
  hand-editing a number with no evidence behind it.
- Weighted/percentage rubric scoring — unweighted components only, as
  today.
- Automatic evaluation on commit sync — on-demand only.

## Verification

1. Migration script against a dev DB copy: confirm `projectRubrics.get("Major Project")`
   matches pre-migration `majorProjectRubric`, and `teamService.updateTeamMarks`-adjacent
   rubric reads still work.
2. Unit-test `evaluationService`'s validation step against mocked Claude
   responses: valid response persists correctly; missing key, out-of-range
   score, and empty remark each trigger the one retry and then fail closed
   without writing `project.marks` or a `"succeeded"` `Evaluation` record.
3. Exercise `POST /:projectId/evaluate` as ADMIN/TEACHER (success path with
   a mocked Anthropic client) and as STUDENT (expect 403).
4. Confirm a real (non-mocked, dev-credentials) run end-to-end against a
   small real test repo: rubric configured, evaluate, confirm `project.marks`,
   the `Evaluation` audit record, and the Sheet mirror column all agree,
   and every component below its `maxMarks` carries a concrete, evidenced
   remark.
5. Confirm the 60-second cooldown rejects an immediate re-run and accepts
   one after it elapses.
6. Frontend: as ADMIN/TEACHER, evaluate a project of each of the four
   types plus a team, confirm the breakdown and history render correctly;
   as a student, confirm no evaluate/entry controls are visible.
