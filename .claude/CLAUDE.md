# Application Development Course Management System (ADCMS) — Claude Code Instructions

## 1. Project Identity

ADCMS (Application Development Course Management System) is an internal academic platform for managing an Application Development course.

The platform supports:

- Students
- Teachers / Faculty
- Course Administrators

Students manage their projects, problem statements, GitHub repositories, project progress, commit history, and viva information.

Teachers evaluate project development history.

Administrators manage course-level data and configuration.

The complete product specification is documented in:

`docs/product-requirements.md`

---

## 2. Source of Truth

Use the following hierarchy when making decisions:

1. `docs/product-requirements.md` — Product requirements
2. `.claude/rules/` — Engineering rules
3. Existing source code — Current implementation
4. Other documentation — Supporting context

Do not invent requirements when the existing documentation does not define them.

If an important requirement is ambiguous, ask before making a major architectural decision.

---

## 3. Before Making Changes

Before modifying code:

1. Understand the relevant existing code.
2. Read the relevant documentation.
3. Read the applicable `.claude/rules/` file.
4. Identify existing patterns and conventions.
5. Reuse existing infrastructure where reasonable.
6. Determine the smallest appropriate change.
7. Check for possible side effects.

Do not immediately rewrite existing code just because another approach appears cleaner.

---

## 4. Development Philosophy

Prioritize:

1. Correctness
2. Simplicity
3. Maintainability
4. Security
5. Professional UX
6. Visual polish

Prefer simple solutions that are easy for another developer to understand.

Avoid unnecessary abstraction.

Do not build complexity for hypothetical future requirements.

---

## 5. Architecture Philosophy

The intended architecture is:

React + Tailwind
       ↓
Express API
       ↓
MongoDB
       ↓
External Integrations
   ├── GitHub
   └── Google Sheets


Keep the system modular but simple.

Do not introduce technologies such as:

* Microservices
* Kafka
* Redis
* GraphQL
* CQRS
* Event buses
* WebSockets
* Complex workflow engines

unless a documented requirement explicitly requires them.

---

## 6. Code Changes

When implementing a feature:

* Make focused changes.
* Keep functions and components understandable.
* Follow existing project conventions.
* Avoid unnecessary file creation.
* Avoid unnecessary dependencies.
* Avoid unrelated refactoring.
* Preserve existing working behavior.
* Handle errors appropriately.
* Validate inputs at appropriate boundaries.
* Keep business rules on the backend where required.

Do not modify unrelated parts of the application.

---

## 7. Backend Principles

Backend responsibilities include:

* Business rules
* Authorization
* Validation
* Database operations
* GitHub integration
* Google Sheets integration
* Synchronization
* Historical commit integrity

Never rely only on frontend restrictions for security-sensitive rules.

For example:

Students must not be able to modify historical commits or viva marks even if the UI does not expose controls for doing so.

---

## 8. Data Integrity

Captured GitHub commits represent official historical evaluation evidence.

Treat captured commit records as immutable historical data.

Do not create functionality that allows students to:

* Edit captured commits
* Delete captured commits
* Modify commit dates
* Modify commit messages
* Create fake timeline entries

Prevent duplicate commit records.

Use appropriate unique identifiers such as commit SHA where applicable.

---

## 9. External Integrations

GitHub and Google Sheets are external systems.

Treat external API failures as expected possibilities.

Implement appropriate:

* Validation
* Error handling
* Loading states
* Failure states
* Retry behavior where appropriate
* Synchronization tracking

Never expose external service credentials to the frontend.

---

## 10. Frontend Principles

The frontend should be:

* Clean
* Professional
* Responsive
* Accessible
* Consistent
* Easy to understand

Avoid:

* Excessive animations
* Glassmorphism
* Neon effects
* Heavy gradients
* Decorative effects without purpose
* Generic AI-dashboard aesthetics
* Over-engineered component abstractions

Follow the detailed frontend and UI/UX rules in:

`.claude/rules/frontend.md`

`.claude/rules/ui-ux.md`

---

## 11. Security

Security is a backend responsibility.

Always consider:

* Authentication
* Authorization
* Input validation
* Resource ownership
* Credential protection
* API security
* Environment variables
* Sensitive data exposure

Never commit secrets.

Never expose:

* MongoDB credentials
* GitHub credentials
* Google credentials
* API secrets

Refer to:

`.claude/rules/security.md`

---

## 12. Documentation

Important project documentation:

text
docs/
├── product-requirements.md
├── architecture.md
├── api.md
├── data-model.md
└── integrations.md


Read relevant documentation before implementing changes.

When implementation significantly changes documented behavior, update the relevant documentation.

Do not create documentation merely for the sake of documentation.

---

## 13. Rules

Engineering-specific rules are maintained separately:

.claude/rules/
├── general.md
├── frontend.md
├── backend.md
├── database.md
├── integration.md
├── security.md
└── ui-ux.md


Read the relevant rule file before working in that area.

Do not duplicate the complete contents of these files inside `CLAUDE.md`.

---

## 14. Testing

After making a meaningful change:

1. Run the relevant checks.
2. Verify the affected functionality.
3. Check for regressions.
4. Fix issues before considering the task complete.

Prefer targeted tests and validation over unnecessary full-system work.

---

## 15. Change Discipline

Before finishing a task, verify:

* The requested behavior works.
* Existing behavior was not unnecessarily changed.
* Security-sensitive rules remain enforced.
* No unnecessary dependencies were added.
* No unrelated files were modified.
* Relevant documentation is still accurate.

---

## 16. When Requirements Conflict

If requirements appear to conflict:

1. Identify the conflict.
2. Prefer explicit product requirements over assumptions.
3. Prefer existing documented architecture over introducing new architecture.
4. Do not silently make a major product decision.
5. Ask for clarification when the decision materially affects the system.

---

## 17. General Rule

Do not optimize for writing more code.

Optimize for building the simplest correct solution that satisfies the product requirements and fits the existing codebase.


## 18. Git and Commit Discipline

Claude is responsible for creating Git commits when meaningful work is completed.

The developer is responsible only for pushing commits to GitHub.

Claude STRICTLY MUST NEVER push code to GitHub.

Keep commits:
- Small
- Focused
- Logical
- Meaningful

Do not bundle large amounts of unrelated work into a single commit.

Each commit should represent one clear logical change.

Examples:

feat: add project repository submission
fix: prevent duplicate commit records
refactor: simplify project service
docs: update project requirements

