# Application Development Course Management System (ADCMS)

ADCMS is an internal platform for running an Application Development course. It gives students a place to pick a problem statement, submit a GitHub repository, and track development progress; gives teachers and administrators a way to evaluate that progress against an immutable commit history; and gives administrators the tools to configure and operate the course.

The core problem it solves: development activity and evaluation evidence (commits, viva marks, problem statements) live in different systems — GitHub, Google Sheets, and manual review — and need to be pulled into one consistent, tamper-proof view per student without asking anyone to trust self-reported progress.

## Contents

- [Key Features](#key-features)
- [By the Numbers](#by-the-numbers)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Development](#development)
- [Deployment](#deployment)
- [Engineering Principles](#engineering-principles)
- [AI-Native Development Workflow](#ai-native-development-workflow)

## Key Features

**Platform-wide**
- Google Sign-In is the only way to create an account — self-service password registration was deliberately removed. Campus and, where applicable, teacher role are auto-assigned from the verified email domain.
- Multi-campus support: problem statements, sync deadlines, and the Marks Portal / Viva Marks / team-roster Google Sheets are all scoped per campus, with admin-configurable overrides.

**For students**
- Four fixed project slots (Major Project, Terminal Application, Desktop Application, Mobile Application), each tracked through `Not Started → Problem Selected → Repository Submitted → In Progress → Completed`.
- Problem statement selection sourced live from a Google Sheet, with a one-time-change allowance per project.
- GitHub repository submission with server-side verification before it's accepted, also allowing one change (which deliberately clears previously captured commits for that project — see [Data Integrity](#engineering-principles)).
- A read-only, week-bucketed commit timeline built from real GitHub history, plus per-commit diff detail.
- A personal Marks Portal view combining project marks and viva marks.
- Students on a staff-formed group project are linked into a team: the repository and commit history live on one member's project and are shared read-only with teammates.

**For teachers and administrators**
- A student roster and a per-student, per-project view of the same status, repository, and commit timeline data students see, plus the equivalent team-level view for group projects.
- Cross-student and cross-team weekly analytics: commit counts, students/teams who went quiet, and week-over-week trend.
- Capstone grading across ASD, ISD, and DE subjects — evaluator-entered component scores, with the DE final score always computed server-side from a configurable rubric, never accepted from the client.

**For administrators**
- Configurable GitHub sync frequency (once / twice / three times per week) and a manual "sync now" trigger.
- Campus management: create or deactivate campuses, and configure per-campus Google Sheet IDs and deadline overrides.
- Capstone rubric configuration (component weights and structure per subject) through an admin UI, without a code change.
- Student lifecycle management: clear a submitted repository, reset a project, remove a student, or reset a student's password (admin-chosen or randomly generated) — each destructive action gated behind a typed confirmation.
- A full user directory across all roles.

## By the Numbers

Every figure below is derived directly from the repository (`git log`, route/model/service file counts) — nothing here is aspirational.

| | |
|---|---|
| API endpoints | 61, across 12 resource route files |
| Mongoose models | 7 (`User`, `Project`, `Commit`, `Settings`, `Campus`, `Team`, `CapstoneMark`) |
| Backend services | 23, plus 14 controllers keeping HTTP concerns out of business logic |
| Frontend | 32 components, 13 pages, 12 API client modules |
| Backend tests | 6 Jest suites on `mongodb-memory-server`, covering auth, analytics, project provisioning, and team-roster validation |
| Commit history | 246 commits since project start (2026-08-17 → 2026-09-26) |
| Engineering docs | 6 living documents (product requirements, architecture, data model, API reference, integrations, phase log) tracking 37 implementation phases |

## Architecture

ADCMS follows a strict layered request flow. The frontend never talks to MongoDB, GitHub, or Google Sheets directly — everything crosses the API.

```text
React (Vite) + Tailwind
        │  fetch, credentials: "include"
        ▼
Express API
  Route → Middleware (auth/role/ownership) → Controller → Service
        │
        ▼
  MongoDB (Mongoose)          External integrations
  Users · Projects · Campuses   ├── GitHub (verify repo, sync commits)
  Commits · Teams · Settings    └── Google Sheets (problem statements,
  CapstoneMarks                      viva marks, marks-portal roster,
                                      team roster, capstone marks)
```

Notable architectural decisions:

- **JWT in an httpOnly cookie**, not server sessions or a token read by frontend JS. `sameSite`/`secure` are set conditionally: `none`+`secure` in production, since the client (Vercel) and server (Render) are on different origins; `lax` in development, where the Vite dev server proxies `/api` to the backend.
- **Authorization is enforced only on the backend** (`requireAuth`, `requireRole`, `loadProject` + ownership checks). The frontend hides admin-only UI for usability, but every protected route re-checks role and ownership server-side.
- **Commit sync is externally triggered**, not an in-process timer. Render's free tier sleeps idle services, so a `setInterval`-based scheduler is unreliable; a scheduled GitHub Actions workflow instead calls `POST /api/internal/sync-sweep` three times a week (Mon/Wed/Fri), authenticated with a shared secret header, independent of any per-project sync-frequency setting.
- **Full commit history is refetched on every sync**, not an incremental fetch since the last sync. An earlier incremental approach silently and permanently dropped commits that were authored before a sync but pushed after it; deduplication against already-stored SHAs (plus a unique index) makes a full refetch safe and idempotent.
- **Captured commits are immutable historical evaluation evidence.** The one documented exception is: changing a project's submitted repository deletes that project's previously captured commits, since they no longer belong to the active repository — done as a single database transaction alongside the repository update.

See [`docs/architecture.md`](docs/architecture.md), [`docs/data-model.md`](docs/data-model.md), [`docs/api.md`](docs/api.md), and [`docs/integrations.md`](docs/integrations.md) for full detail.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, React Router 7, Tailwind CSS, Vite |
| Backend | Node.js, Express 4 |
| Database | MongoDB, Mongoose 8 |
| Auth | JWT (`jsonwebtoken`), httpOnly cookies, bcryptjs |
| External integrations | GitHub REST API (native `fetch`), Google Sheets API (`googleapis`, service account) |
| Scheduling | GitHub Actions (scheduled workflow) |
| Deployment | Vercel (frontend), Render (backend) |

The frontend uses no state library beyond React Context (auth session only) and no HTTP client beyond native `fetch` — deliberate choices to keep the client simple given the app's scope.

## Project Structure

```text
ADCMS/
├── client/                    React + Vite frontend
│   └── src/
│       ├── api/                One thin fetch-based module per resource (auth, projects, commits, ...)
│       ├── components/          Shared UI: modals, badges, timeline, diff view, route guards
│       ├── context/              AuthContext — the app's only global state
│       ├── pages/                One page per route (Dashboard, ProjectDetail, StudentList, Settings, ...)
│       └── App.jsx                Route table
│
├── server/                    Express backend
│   └── src/
│       ├── routes/               HTTP method + path + middleware + controller, nothing else
│       ├── controllers/          Parse request, call a service, shape the response
│       ├── services/              Business logic: auth, projects, commit sync, analytics,
│       │                          GitHub integration, Google Sheets integration
│       ├── models/                 Mongoose schemas: User, Project, Commit, Settings,
│       │                          Campus, Team, CapstoneMark
│       ├── middleware/            requireAuth, requireRole, project ownership, sync-secret check
│       ├── constants/              Roles, project types, project statuses, sync frequencies
│       ├── config/                  Database connection
│       └── utils/                    AppError, week-bucketing helper shared by timeline + analytics
│
├── docs/                      Product requirements and living technical documentation
├── .claude/                   Repository-level AI development instructions (see below)
├── .github/workflows/         Scheduled GitHub Actions sync trigger
└── render.yaml                 Render service definition (backend)
```

Each backend layer has one responsibility: routes never contain business logic, controllers never talk to the database directly, and integration-specific code (GitHub, Google Sheets) stays behind a service boundary so the rest of the app never depends on their implementation details.

## Getting Started

### Prerequisites

- Node.js and npm
- A MongoDB connection string (local or hosted)
- A GitHub personal access token (for repository verification and commit sync)
- A Google Cloud service account with access to the per-campus Google Sheets (problem statements, viva marks, marks-portal roster, team roster, capstone marks)

### Install

```bash
git clone <repository-url>
cd "ADCMS"
npm install --prefix server
npm install --prefix client
```

### Configure

Copy the example env files and fill in real values:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

See [Environment Variables](#environment-variables) for what each key controls.

### Run

From the repository root:

```bash
npm run dev
```

This runs the backend (`nodemon`, port 5001) and frontend (Vite, port 5173) concurrently, with colored, prefixed logs. The Vite dev server proxies `/api` requests to the backend, so the app works without setting `VITE_API_URL` locally.

## Environment Variables

### `server/.env`

| Variable | Purpose |
|---|---|
| `PORT` | Port the Express server listens on |
| `CLIENT_ORIGIN` | Allowed CORS origin for the frontend |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Signing secret for auth JWTs |
| `GITHUB_TOKEN` | GitHub PAT used for repository verification and commit sync |
| `GOOGLE_SHEETS_CLIENT_EMAIL` | Service account email for Google Sheets access |
| `GOOGLE_SHEETS_PRIVATE_KEY` | Service account private key |
| `GOOGLE_SHEETS_PROBLEM_STATEMENTS_ID` | Spreadsheet ID for problem statements |
| `GOOGLE_SHEETS_VIVA_MARKS_ID_<CAMPUS>` | Per-campus spreadsheet ID for viva marks (read/write; e.g. `_ADYPU`, `_RU`) |
| `GOOGLE_SHEETS_MARKS_PORTAL_ID_<CAMPUS>` | Per-campus spreadsheet ID for the marks-portal roster (read/write) |
| `GOOGLE_SHEETS_MAJOR_EVAL_ID` | Major Project evaluation workbook (consistency + project marks, read-only) |
| `GOOGLE_SHEETS_AD_VIDEO_ID` | Major Project AD video Grades sheet (read-only) |
| `GOOGLE_SHEETS_ISD_VIDEO_ID` | Major Project ISD Online video Grades sheet (read-only) |
| `SYNC_TRIGGER_SECRET` | Shared secret required on `X-Sync-Secret` to call the internal sync-sweep endpoint |
| `GOOGLE_OAUTH_CLIENT_ID` | Google OAuth 2.0 Client ID (Web application type), used to verify Google Sign-In credentials. Public/non-secret value — no client secret is needed, since the app uses Google Identity Services' client-side ID-token flow. |

### `client/.env`

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Base URL of the backend API. Omit in local development to use the Vite proxy; set to the deployed backend URL (e.g. `https://ad-portal.onrender.com/api`) in production. |
| `VITE_GOOGLE_OAUTH_CLIENT_ID` | Same value as `GOOGLE_OAUTH_CLIENT_ID` above — safe to ship in the client bundle. The "Sign in with Google" button only renders when this is set. |

None of the above are ever sent to the frontend, logged, or returned in an API response, except `VITE_GOOGLE_OAUTH_CLIENT_ID` which is a public identifier by design (not a secret). Real values live only in `server/.env` (gitignored) and the hosting platform's environment configuration.

## Development

```bash
npm run dev                    # backend + frontend together, from repo root
npm run dev --prefix server    # backend only (nodemon)
npm run dev --prefix client    # frontend only (Vite)
```

```bash
npm test --prefix server       # Jest, backed by mongodb-memory-server (no external DB needed)
```

The backend has 6 Jest suites covering the behavior most likely to break silently: Google Sign-In account creation/linking (including domain-based teacher assignment), Google ID-token verification, idempotent/concurrent-safe creation of a student's four project slots, team-size roster validation against per-campus overrides, activity-analytics aggregation, and admin teacher removal. The frontend has no test setup yet (no Vitest/RTL configured) — verification there is manual against the running app.

## Deployment

- **Frontend** deploys to **Vercel**. `client/vercel.json` rewrites all paths to `index.html` for client-side routing.
- **Backend** deploys to **Render** as a free-tier web service. `render.yaml` documents the intended service definition and required environment variables; the live service was provisioned manually in the Render dashboard.
- **Commit synchronization** is not driven by an in-process timer, since Render's free tier sleeps idle services. A scheduled GitHub Actions workflow (`.github/workflows/sync-sweep.yml`) instead calls `POST /api/internal/sync-sweep` on the deployed backend every Monday, Wednesday, and Friday, authenticated with `SYNC_TRIGGER_SECRET`, with a manual `workflow_dispatch` trigger available for on-demand runs.
- **Viva days**: set the repository variable `VIVA_KEEP_WARM=true` (Settings → Secrets and variables → Actions → Variables) so `.github/workflows/viva-keep-warm.yml` pings the backend every 10 minutes from 9:40 AM to 6:20 PM IST and students' Join buttons don't wait on a cold start. Set it back to anything else afterwards; the job is then skipped and uses no Actions minutes. Instructors should turn off Google Meet's "Quick access" so each student must be admitted — the Meet link is permanent per instructor, so admitting is the real access control.

## Engineering Principles

- **Correctness and data integrity first.** Captured commits are treated as official evaluation evidence: students cannot edit, delete, or backdate them. The one intentional exception (a repository change clearing that project's commit history) is explicit, transactional, and documented — not an oversight.
- **Backend-enforced security.** Authentication, authorization, and resource ownership are never assumed from frontend behavior. Every project-scoped route re-verifies that the requesting user actually owns or is permitted to view that project.
- **Idempotent integrations.** Commit sync can be safely re-run at any time — SHA-based deduplication plus a unique `(project, sha)` index means a repeated or retried sync sweep cannot create duplicate records.
- **Simplicity over speculative architecture.** No microservices, message queues, GraphQL layer, or client-side state library — the problem this app solves doesn't need them, and the codebase is intentionally kept to a straightforward layered Express + React design.
- **Documentation as a living artifact.** `docs/` is expected to reflect actual backend behavior, not aspirational behavior; discrepancies discovered between documentation and code are treated as bugs to fix, not ignored.

## AI-Native Development Workflow

This project is developed using an AI-native workflow: Claude Code acts as an active engineering collaborator, not a code-generation shortcut.

```text
Human direction → AI-assisted implementation → Engineering review → Testing → Production
```

- **The human owns requirements, architecture, and final decisions.** Product scope lives in [`docs/product-requirements.md`](docs/product-requirements.md); every implementation phase and its outcome — 37 phases and counting, across 246 commits — is tracked in [`docs/phases.md`](docs/phases.md), including phases that were built, reverted, and rebuilt differently once a constraint became clear.
- **Claude assists with implementation, debugging, refactoring, and documentation** within that scope: exploring the existing codebase before changing it, implementing features against the documented data model and API contracts, and keeping `docs/` synchronized with actual backend behavior as it changes.
- **Repository-level instructions in [`.claude/`](.claude/) encode project context and engineering standards** so that assistance stays consistent across sessions: `CLAUDE.md` defines project identity, the documentation source-of-truth hierarchy, and architecture constraints; seven `rules/` files define concrete standards for backend, frontend, database, security, integrations, and UI/UX work (for example: ownership must always be re-verified server-side, captured commits must remain immutable, and external API credentials must never reach the frontend).
- **Every change is still subject to engineering review before it's considered done** — verifying the requested behavior actually works, checking for regressions, and confirming security-sensitive rules remain enforced, per the completion checklists in `.claude/rules/`.
- **Proposals get scoped and documented before they get built, and are deferred in the open when they don't clear the bar.** `Evaluation Plan.md` at the repo root, for instance, is a written proposal for AI-assisted rubric evaluation — deliberately left as a documented proposal rather than shipped, pending a clearer case for it against the existing evaluator workflow.

This structure is what allowed real defects to be found and fixed deliberately rather than accidentally — for example, the incremental-sync data-loss bug (Phase 24) and the abandoned email-based password reset (Phase 18) were both identified, documented, and corrected as part of the normal review process, not discovered after the fact.
