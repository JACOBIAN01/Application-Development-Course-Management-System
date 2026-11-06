# Application Development Course Dashboard — Product Requirements

## 1. Product Overview

The Application Development Course Dashboard is an internal academic portal for managing student projects, problem statements, GitHub repositories, project progress, commit history, and viva evaluation.

The platform is used by:

- Students
- Teachers / Faculty
- Course Administrators

The product should feel professional, academic, technical, trustworthy, and production-ready.

---

## 2. Users & Roles

### Student

Students can:

- View their course dashboard
- View their four projects
- Select problem statements
- Submit GitHub repositories
- Submit a link to their AI chat history, per project
- View project status
- View captured commits
- View the official project timeline
- View commit/code changes
- View viva marks
- Book one viva slot, if staff have added them to the viva list (§14b)

Students cannot:

- Modify or delete captured commits
- Modify historical commit information
- Create fake timeline entries
- Modify viva marks
- Change or cancel their own viva booking
- Access another student's projects
- Modify project ownership

### Teacher / Faculty ("Instructor")

Displayed in the UI as "Instructor" (the stored role value remains
`teacher` - this is a display-only relabel, not a new role).

Teachers/Instructors can:

- View student projects
- View selected problem statements
- View submitted GitHub repositories
- View project timelines
- View captured commits
- Inspect code changes
- Evaluate student progress
- View course-wide analytics
- Trigger a manual GitHub sync ("Sync Now")
- Enter/edit a Major Project team's marks
- Release and delete their own viva slots, manage the viva eligible list,
  record viva attendance, and enter/overwrite any student's viva mark (§14b)

Teachers/Instructors cannot:

- View or manage campuses
- View the full Users list
- Edit the automatic sync frequency
- Perform any other write/destructive action (reset a student's password, remove a student, remove an instructor, clear/reset a project) - these remain Administrator-only

Registrants with an `@newtonschool.co` email are automatically registered
as Teacher/Instructor instead of Student. Every new account, for every
role, is created exclusively through Google Sign-In, where Google itself
verifies the email before the role is assigned (see §27) - there is no
self-service password registration at all. Existing password-based
accounts (created before this change) keep logging in with their
password unchanged; Google Sign-In is simply available to every role
alongside that, and signing in with Google using an email that already
has a password account links Google onto it rather than creating a
duplicate.

### Administrator

Administrators can:

- View students
- View projects
- View repositories
- View commits
- View project timelines
- View project progress
- Configure GitHub synchronization frequency
- Manage campuses (create, edit, deactivate/activate) — see §5a
- View the full list of every account regardless of role
- Reset a student's password
- Reset another administrator's or a teacher's password — never their
  own account, and never a student's through this path (students use
  the dedicated student-reset action above)
- Remove a student account, or clear/reset one of their projects
- View the course-wide Analytics Dashboard, filterable by campus

---

## 3. Project Model

Each student has exactly four project slots:

1. Major Project
2. Terminal Application
3. Desktop Application
4. Mobile Application

Each project has its own project dashboard.

---

## 4. Student Workflow

```text
Login
  ↓
Course Dashboard
  ↓
Select Project
  ↓
Select Problem Statement
  ↓
Submit GitHub Repository
  ↓
GitHub Commits Synchronized
  ↓
Official Project Timeline
  ↓
Viva Evaluation
  ↓
View Viva Marks
````

---

## 5. Problem Statements

Problem statements are sourced from Google Sheets.

Students can:

* View available problem statements
* Select one problem statement for a project
* View the selected problem statement on the project dashboard

A project can have only one selected problem statement at a time. A student
change their selection any number of times, but not more than once every
24 hours per project. Each selection is logged with who selected it and
when, and the project card shows this as a short badge (expandable into the
full log once the statement has been changed). An admin reset clears the
log and the cooldown.

A Major Project team shares **one** problem statement. Any member may make
the first pick; it then appears for every teammate, who get no Select or
Change option. Only the member who selected it may change it (subject to the same 24-hour cooldown).

**Problem statement exclusivity is per campus, not global.** The same
problem statement may be selected independently by one student from each
campus at a time, but not twice within the same campus. See §5a.

**Exception: "Shared" problem statements.** An admin may designate a
specific problem statement as `Shared` (via the sheet's `STATUS` column).
A shared problem statement can be selected by any number of students at
once — no exclusivity applies, per campus or otherwise. Shared problem
statements are restricted to Minor Projects (Terminal/Desktop/Mobile
Application) and cannot be selected for a Major Project.

Problem statement selection must be enforced by the backend.

---

## 5a. Campus Management

Students belong to a campus (e.g. RU, ADYPU), auto-assigned at registration
from their email domain. Campuses are administrator-managed, not a fixed
list — administrators can add campuses beyond the initial two, edit a
campus's name or email domain, and deactivate (not delete) a campus that
already has students.

Registration is never rejected for an unmatched email domain — a student
whose email doesn't match any active campus simply registers as a normal
student with no campus assigned (the same as teacher/admin accounts).
Campus determines which problem statement pool a student draws from; it is
not a registration gate.

Campus scoping applies specifically to problem statement selection
exclusivity (§5). It does **not** restrict teacher/administrator visibility
— teachers and admins continue to see all students and projects across
every campus (§18, §19). Wherever a student's identity is shown to staff,
their campus is displayed alongside it.

A student can edit their own email from their Profile page. If they have
no campus, a warning is shown in the top navigation prompting them to
update their email to their official campus email. Editing email
re-derives campus the same way registration does, but **never** changes
the student's role — role is decided once, at registration.

---

## 5b. URN Requirement

A URN (University Registration Number) is mandatory for every student
account — it is what matches a student to their row in the Marks Portal
and Viva Marks Google Sheets, which are keyed by URN, not email. It is
collected at registration and cannot be left blank for a student
registrant. Teacher/administrator accounts have no URN.

A student without a URN — most relevantly one who registered before this
requirement existed — sees a warning in the top navigation and on their
Profile page, prompting them to add it, following the same pattern as the
"no campus assigned" warning (§5a). A student can add or edit their own
URN at any time from their Profile page; doing so best-effort creates
their Marks Portal / Viva Marks roster row if one doesn't already exist,
the same self-healing behavior registration already relies on.

A student missing a campus, a URN, or both cannot select or change a
problem statement until the missing field is resolved — problem statement
exclusivity is keyed on campus (§5), so a campus-less student would
otherwise be pooled with every other campus-less student instead of
scoped correctly, and a missing URN means their Marks Portal/Viva Marks
roster row isn't reliably reachable. The "Select Problem Statement" /
"Change" action is disabled with an inline message pointing back to the
warning; this is enforced on the backend as well, not just hidden in the
UI.

---

## 6. Project Status

Projects should use simple statuses:

* Not Started
* Problem Selected
* Repository Submitted
* In Progress
* Completed

Status should be based on the project's actual state and should not require complex scoring logic.

---

## 7. Project Dashboard

Each project dashboard should display:

* Project type
* Project title
* Selected problem statement
* Project status
* GitHub repository
* AI chat history link
* Submitted executable (Desktop Application / Mobile Application only)
* Submission deadline countdown, if configured for that project type
* Last synchronization time
* Commit count
* Official project timeline

The problem statement section should display the relevant description and requirements.

---

## 8. GitHub Repository

Students can submit a GitHub repository for each project.

The system must:

* Validate the repository URL
* Store the repository information
* Display the submitted repository
* Retrieve repository commits

A student may change their submitted repository exactly once per project.
Changing the repository permanently deletes that project's previously
captured commit history, and the student must be clearly warned before
confirming.

The application does not need to become a full GitHub clone.

---

## 8a. AI Chat History Link

Students can submit a link to their AI chat history (e.g. a ChatGPT or
Claude share link) for each project, alongside the GitHub repository.

The system must:

* Validate the link as a generic `http`/`https` URL
* Store the link
* Display the submitted link
* Allow the student to update it at any time

Unlike the GitHub repository and problem statement fields, there is no
one-time-change restriction — a student may resubmit this link as often
as needed. The link is not verified against any external service (no
platform allowlist, no existence check).

---

## 8b. Executable Submission

For the **Desktop Application** and **Mobile Application** project types
only, students must additionally submit the built executable — a `.dmg`
file for Desktop Application, an `.apk` file for Mobile Application. This
is required alongside the GitHub repository, not instead of it; the
repository continues to be evaluated through commit history like every
other project type.

The system must:

* Accept only the file extension matching the project's type
* Reject files above a configured maximum size (50MB)
* Store the submitted file
* Display the submitted file and allow the owning student, teachers, and
  administrators to download it
* Allow the student to replace it at any time

Unlike the GitHub repository field, there is no one-time-change
restriction — a student may replace their submitted executable as often
as needed. The file is not otherwise validated (e.g. not scanned or
executed) beyond its extension and size.

Students may also submit a **build link** for these two project types — a
link to the build hosted elsewhere (e.g. uploaded to Google Drive). It is
optional, shown alongside the executable to students, teachers and
administrators, validated only as a generic `http`/`https` URL, and may be
updated at any time.

Major Project has an equivalent optional **submission link** for its
deliverables (e.g. a Google Drive folder), with the same rules. For a team
Major Project there is one shared link per team: any member may submit or
update it, and every member sees the same link.

---

## 8c. Submission Deadlines

An administrator can configure a submission deadline for each of the four
project types (Major Project, Terminal Application, Desktop Application,
Mobile Application), **per campus** — e.g. Campus A's "Desktop
Application" deadline can differ from Campus B's. There is no
platform-wide default and no per-student deadline; a campus's configured
deadline applies to every student at that campus.

A student's effective deadline for a project type is whatever their
campus has configured for that type, or no deadline at all if the campus
has no value set for it. A campus-less student (a real, allowed case —
see §5a) always has no deadline.

Each project's dashboard card displays a countdown against the student's
effective deadline for that type (e.g. "3d 4h left"), turning red as the
deadline approaches and clearly marking the project "Overdue" once it has
passed — unless the project's repository has already been submitted, in
which case no overdue warning is shown. A project type with no effective deadline configured for the
student's campus shows no countdown.

Deadlines are informational only: they communicate urgency to students,
but the system does not reject a submission made after a deadline has
passed.

---

## 8d. Major Project Teams

Major Project can be run as either an **Individual** submission (the
default, and the only mode for Terminal/Desktop/Mobile Application) or a
**Group** submission, configured per campus by an administrator. There is
no per-student override — every student at a campus follows that campus's
configured mode.

On a Group-mode campus, teams are formed entirely by course staff — there
is no student-facing team formation flow. Team size is admin-configurable
per campus (a "Team Size" setting, plus optional Min/Max bounds),
defaulting to 3; it can't exceed 3, since the Group Project MasterSheet
has 3 member column groups. Staff maintain that sheet (a Google Sheet)
listing each group's name and its members (name + URN, up to 3); an
administrator imports it into the app via a manual **"Sync Teams"**
action in Config — a row is rejected with a clear error if its member
count falls outside the campus's configured range (Team Size alone when
no Min/Max override is set, otherwise between Min and Max). A membership
change to an already-synced group is not applied automatically — the
admin must dissolve the existing team first, then re-sync, so a
mistaken/corrected sheet edit can never silently reassign already-captured
evaluation evidence.

Once formed:

* The team shares a **single GitHub repository**. Any member may submit
  or change it in-app (the usual one-time-change rule applies to the team
  as a whole, not per student), and every member sees the same
  repository, commit history, and official timeline. The submitted URL is
  mirrored back into the sheet.
* Each student enters **their own GitHub account** in-app (verified
  against GitHub before being accepted), so each captured commit in the
  shared repository can be credited to whichever member actually authored
  it — the Major Project detail page shows a per-member commit
  breakdown, in addition to the shared timeline.
* Major Project marks are entered against an **admin-configurable
  rubric** (a set of marking components, plus a separately-entered Final
  Marks) — admin and teacher can enter/update a team's marks in-app,
  which immediately syncs to the sheet; adding or removing a rubric
  component adds or removes the matching column in the sheet. A student
  sees their team's marks read-only, and their Marks Portal total
  reflects the team's Final Marks.
* If an administrator removes a student from the course, or resets their
  Major Project, the team is dissolved but a remaining teammate keeps the
  repository and captured commit history.

Individual-mode campuses (the default, including RU) are unaffected —
Major Project behaves exactly like every other project type for them.

---

## 9. GitHub Integration

GitHub is used to track project development progress.

The system periodically retrieves commits from the submitted repository.

Supported synchronization frequencies:

* Once per week
* Twice per week
* Three times per week

The synchronization frequency should be configurable by an administrator.

---

## 10. Commit Synchronization

The synchronization process should:

1. Identify the submitted repository.
2. Retrieve commits from GitHub.
3. Identify already stored commits.
4. Store only new commits.
5. Store required code/change information.
6. Update the synchronization timestamp.

Duplicate commits must not be stored.

Commit SHA/hash should be used as the unique identifier wherever appropriate.

---

## 11. Commit Information

A captured commit may contain:

* Commit SHA
* Repository ID
* Student ID
* Project ID
* Commit message
* Author
* Commit date
* GitHub URL
* Files changed
* Additions
* Deletions
* Synchronization timestamp
* Relevant code snapshot/snippet where required

Only information required by the application should be stored.

---

## 12. Official Project Timeline

The platform's captured commit timeline is the official source of truth for project evaluation.

The timeline should show the historical development of the project.

Example:

```text
Week 1
  Initial project setup

Week 2
  Added authentication

Week 3
  Added project dashboard
```

Teachers should be able to understand project development without manually reconstructing history from GitHub.

---

## 13. Timeline Integrity

Once a commit has been captured by the platform, it becomes historical evaluation evidence.

Students cannot:

* Edit captured commits
* Delete captured commits
* Change commit dates
* Change commit messages
* Modify commit metadata
* Create fake timeline entries

Captured historical records should remain available even if the original GitHub commit is later changed or removed.

---

## 14. Viva

Each student has a single **Viva** mark (out of 10). The earlier Viva 1 /
Viva 2 split is retired; the old Viva 2 sheet column is no longer read or
written but is never cleared.

Teachers enter viva marks either directly in the Viva Marks Google Sheet or
through the staff Viva page (§14b), which writes straight to the same sheet.

The portal retrieves and displays the latest marks.

Students cannot modify viva marks.

If marks have not been published, display:

```text
Not Evaluated
```

---

## 14b. Viva Slot Booking & Evaluation

Vivas run as scheduled Google Meet calls. All times are IST.

**Slots.** An Administrator or Instructor releases 1-hour slots between
10 AM and 6 PM on a date, for one chosen campus (default ADYPU). An
Administrator may release on behalf of an instructor. Each hour has four
15-minute seats. An instructor can't hold two slots in the same hour. A
slot can be deleted by its instructor or an Administrator only while no
seat in it is booked. Slots can be released at most 60 days ahead.

**Meet link.** Each staff member saves one Google Meet link; every slot
they hold uses it. Staff have an always-enabled **Join Now** for their own
room once it's saved.

**Eligibility.** Only students on the staff-managed viva list can book.
A student must have a URN and a campus to be added. Removing a student
from the list also cancels their booking. While on the list, a student
can't change their URN (viva marks are keyed by URN).

**Booking.** An eligible student sees a "Your Viva" tab after their four
project tabs, showing only their own campus's slots. They pick one exact
15-minute seat and confirm. A student holds at most one booking in total,
across all instructors. Booking closes 1 hour before the seat starts.
Students can't change or cancel a booking themselves.

**Join.** A booked student sees a navbar badge with the date, time and a
Join button. Join works only from 2 minutes before their seat until
2 minutes after it ends (19 minutes); outside that it is gray, and the
backend doesn't send the Meet link at all. Staff can "Reopen Join" for
10 minutes if a student disconnects.

**Changes by staff.** An Administrator can cancel any booking or reschedule
it to any free seat in the student's campus (any instructor). An
Instructor can cancel bookings in their own slots. The student sees an
in-app notice of the change until they dismiss it. A booking is also
cancelled automatically if the student's campus changes, a removed
student's booking is deleted, and an instructor with booked students
can't be removed until those bookings are moved or cancelled.

**Evaluation.** The staff Viva page opens on **Today**: the instructor's
seats for the day with Now/Next, and the selected student's report — their
booking, projects, problem statements, repositories, commit timeline,
attendance (Present/Absent) and Viva mark. The mark input shows the
sheet's current value; saving overwrites the sheet. If the sheet changed
since it was loaded, staff are shown the new value and asked to confirm
the overwrite. Every mark change made through the app is audit-logged
(who, when, old → new). Staff can export the schedule as CSV.

---

## 14a. Marks Portal

Each student has a dedicated Marks Portal page (`/marks`) showing:

* Their name and email
* One card per evaluation component:
  * Major Project (out of 15)
  * Terminal Application (out of 5)
  * Desktop Application (out of 5)
  * Mobile Application (out of 5)
  * Viva (out of 10)
* An overall Total (out of 40) — shown only once every component above
  has been evaluated; not a partial/misleading running sum otherwise

Project marks are entered by teachers through a dedicated Google Sheet
(also the course roster: URN, name, email, and each project's submitted
repository link). Viva marks continue to be sourced separately from the
dedicated Viva Marks sheet (Section 14) — two different sheets, but
displayed together on this one page rather than split across the
dashboard and a separate portal. Students cannot modify their own marks
from either source.

If a component has not been evaluated yet, display:

```text
Not Evaluated
```

Registering an account with a URN adds a row to the roster sheet;
submitting or changing a project's repository updates that project's
repo-link column in the same row.

---

## 15. Google Sheets Integration

Google Sheets is used for:

* Problem statements
* Viva marks
* Marks Portal roster (project marks and submitted repository links)

The frontend must never access Google Sheets credentials directly.

Google Sheets integration must be handled by the backend.

---

## 16. Database

MongoDB stores application-owned persistent data such as:

* Users
* Projects
* Selected problem statements
* GitHub repositories
* Captured commits
* Project status
* Synchronization metadata
* Application settings

Potential collections:

```text
users
projects
commits
settings
```

External data should not be unnecessarily duplicated.

---

## 17. Student Dashboard

The dashboard should provide an academic overview containing:

* Student information
* Four projects
* Project statuses
* Commit counts
* Last synchronization time
* Viva marks

Students should immediately understand:

* What projects they have
* Which problem statement they selected
* Their project status
* Their submitted repository
* Their recorded progress
* Their official timeline
* Their viva marks

---

## 18. Teacher Evaluation

Teachers should be able to follow:

```text
Student
  ↓
Project
  ↓
Problem Statement
  ↓
GitHub Repository
  ↓
Official Timeline
  ↓
Commit History
  ↓
Code Changes
```

The system should make project progress easy to evaluate.

---

## 18a. Course Analytics Dashboard

Teachers and administrators have access to a tabbed Analytics Dashboard
for evaluating course health and student engagement, filterable by
campus (a single filter scopes every tab; teacher/admin visibility
itself remains global regardless of campus — see §27, rule 17):

* **Overview** — at-a-glance KPIs: total students, students engaged in
  the most recent week, students who have never committed, project
  completion rate, repository/AI-chat-history-link submission rates,
  GitHub sync health, and problem statements claimed.
* **Commit Activity** — week-by-week commit trend (chart), and a
  detailed view of one selected week at a time: total commits, students
  committed, lines/files changed, top contributor, week-over-week
  activity, and a per-student commit breakdown.
* **Project Health** — project status breakdown, repository/AI-chat-
  history-link submission rates, a list of projects currently failing
  to synchronize (linking to the affected student), and problem
  statement claim counts.
* **Students** — a searchable roster showing each student's campus and
  engagement status (committed this week / inactive this week / never
  committed).

The dashboard must not require a full page reload to switch tabs or
change the campus filter.

---

## 19. Administrator

Administrators should be able to:

* View students
* View projects
* View repositories
* View commits
* View timelines
* View project progress
* Configure GitHub synchronization frequency
* Manage campuses (create, edit, deactivate/activate) — see §5a
* View the full list of every account, regardless of role
* Reset a student's password, or another administrator's or teacher's
  password (never their own, and never a student's through the
  admin/teacher reset action)
* Remove a student account, or clear/reset one of their projects
* View the course-wide Analytics Dashboard — see §18a

The admin interface should remain simple and focused on course management.

---

## 20. Technology Stack

### Frontend

* React
* Tailwind CSS

### Backend

* Node.js
* Express.js

### Database

* MongoDB

### External Integrations

* GitHub API
* Google Sheets API

---

## 21. Architecture

Target architecture:

```text
React + Tailwind
       ↓
Express API
       ↓
 ┌─────┴─────────────┐
 ↓                   ↓
MongoDB          Google Sheets
       ↓
   GitHub API
```

The system should remain simple and maintainable.

The product does not require:

* Microservices
* GraphQL
* Kafka
* Redis
* CQRS
* Event buses
* WebSockets
* Complex workflow engines
* Unnecessary abstractions

---

## 22. UI/UX Requirements

The product should feel:

* Academic
* Professional
* Technical
* Trustworthy
* Mature

Avoid:

* AI-dashboard aesthetics
* Excessive gradients
* Glassmorphism
* Neon effects
* Excessive animations
* Gaming-style interfaces
* Generic SaaS templates
* Overly decorative interfaces

Prefer:

* Clean layouts
* Clear hierarchy
* Subtle borders
* Small-radius cards
* Minimal shadows
* Consistent spacing
* Professional typography

---

## 23. Brand Colors

Primary:

```text
#174473
```

Accent:

```text
#2B78BC
```

Background:

```text
#FFFFFF
```

Supporting colors:

```text
#EAF2F8
#F5F9FC
#D9E2EC
#172B4D
#5B6B7A
```

Use restrained semantic colors for success, warning, and error states.

---

## 24. Responsive Design

The application should work on:

* Desktop
* Laptop
* Tablet

Desktop usability is the primary priority.

---

## 25. Loading & Error States

The application should provide clear loading states for operations such as:

* Loading projects
* Loading problem statements
* Synchronizing repositories
* Loading commits
* Loading viva marks

User-friendly error states should be provided for:

* GitHub repository errors
* GitHub API failures
* Google Sheets failures
* Database failures
* Missing commits
* Unpublished viva marks

Technical errors should not be exposed directly to users.

---

## 26. Security Requirements

The system must:

* Protect Google credentials
* Protect MongoDB credentials
* Protect GitHub secrets
* Validate API input
* Validate repository URLs
* Enforce backend authorization
* Prevent unauthorized project access
* Prevent modification of historical commits
* Prevent modification of viva marks
* Prevent modification of project ownership

Secrets must never be committed to source control.

Environment variables should be used for sensitive configuration.

---

## 27. Core Business Rules

1. Each student has exactly four project slots.
2. Each project has one selected problem statement.
3. Problem statement selection is controlled by the backend.
4. Each project can have a submitted GitHub repository.
5. GitHub commits are periodically synchronized.
6. Duplicate commits must not be stored.
7. Captured commits form the official project timeline.
8. Students cannot modify historical commit records.
9. Students cannot create fake timeline entries.
10. Students cannot modify viva marks.
11. Students cannot access another student's project.
12. Google Sheets credentials must never be exposed to the frontend.
13. Historical captured commits must remain available.
14. Project progress should remain simple and understandable.
15. A student is auto-assigned to a campus by email domain at registration; if no active campus matches, registration still succeeds with no campus assigned.
16. Problem statement selection is exclusive per campus, not globally — the same problem statement may be held by one student in each campus at a time.
17. Teacher/administrator visibility is not scoped by campus.
18. An admin-designated "Shared" problem statement may be selected by unlimited students and is restricted to Minor Projects.
19. A registrant with a Google-verified `@newtonschool.co` email is automatically registered as Teacher/Instructor instead of Student; this is decided once, at registration. There is no self-service password registration — every new account, of any role, is created exclusively through Google Sign-In, since only Google can verify the registrant actually owns the email.
20. A student may edit their own email; doing so re-derives their campus but never changes their role.
21. Teacher/Instructor access is read-only except for triggering a manual GitHub sync ("Sync Now"), entering/editing a Major Project team's marks, and the viva workflow (releasing/deleting their own viva slots, cancelling bookings in their own slots, managing the viva list, recording attendance, reopening Join, and entering viva marks — §14b); rescheduling a viva booking or cancelling another instructor's booking is Administrator-only; editing sync frequency, managing campuses, viewing the full Users list, and resetting or removing any account remain Administrator-only.
22. Google Sign-In is required to create a new account, but existing password-based accounts (created before self-service password registration was removed) keep logging in with their password unchanged — Google Sign-In is available to them too, alongside their password, and signing in with Google using an email that already has a password-based account links Google to that existing account rather than creating a duplicate.
23. A student may submit or update their AI chat history link for a project at any time — unlike the repository field, there is no one-time-change restriction, and the link is not externally verified.
24. An administrator may reset another administrator's or a teacher's password, but never their own account's password, and never a student's password through that same action — students have their own dedicated reset action.
25. A URN is mandatory for every student registrant (see §5b); a student without one sees a warning, matching the "no campus assigned" warning pattern (§5a), and may add or edit their own URN at any time from their Profile page. A student created via Google Sign-In has no URN until they add one this way.
26. A student missing a campus or a URN cannot select or change a problem statement until it is resolved — enforced on both frontend (disabled action, inline message) and backend.

---

## 28. Functional Requirements

The platform must support:

### Student

* Dashboard
* Four projects
* Problem statement selection
* GitHub repository submission
* AI chat history link submission
* Project status
* Commit history
* Official timeline
* Code/change information
* Viva marks

### Teacher

* Student/project inspection
* Problem statement inspection
* Repository inspection
* Timeline inspection
* Commit inspection
* Code/change inspection
* Course analytics dashboard

### Administrator

* Student management/viewing
* Project management/viewing
* Repository viewing
* Commit viewing
* Timeline viewing
* Progress viewing
* Synchronization configuration
* Campus management
* Full account list (all roles)
* Password reset (students, and other administrators/teachers)
* Student removal, project clear/reset
* Course analytics dashboard

### Integrations

* Google Sheets problem statements
* Google Sheets viva marks
* GitHub repositories
* GitHub commits
* MongoDB application data

---

## 29. Non-Functional Requirements

The application should be:

* Correct
* Simple
* Maintainable
* Secure
* Reliable
* Responsive
* Understandable
* Easy to debug
* Professional

Avoid unnecessary complexity.

---

## 30. Acceptance Criteria

### Student

A student can:

* Access the dashboard
* View all four projects
* Select a problem statement
* Submit a GitHub repository
* Submit or update an AI chat history link
* View project status
* View synchronized commits
* View the official timeline
* View code/change information
* View published viva marks

### Teacher

A teacher can:

* Open a student's project
* View the selected problem statement
* View the repository
* View the official timeline
* Inspect commits
* Inspect code changes
* Understand project progress
* View the course Analytics Dashboard, filtered by campus

### Administrator

An administrator can:

* View students
* View projects
* View repositories
* View commits
* View timelines
* View project progress
* Configure synchronization frequency
* View the full list of every account, regardless of role
* Reset a student's password, or another administrator's/teacher's
  password (never their own, and never a student's through that action)
* Remove a student account, or clear/reset one of their projects
* View the course Analytics Dashboard, filtered by campus

### Security

Students cannot:

* Access another student's project
* Modify project ownership
* Modify historical commits
* Delete captured commits
* Create fake timeline entries
* Modify viva marks

Administrators cannot:

* Reset their own password through the admin/teacher reset action
* Reset a student's password through the admin/teacher reset action
  (only through the dedicated student reset action)

