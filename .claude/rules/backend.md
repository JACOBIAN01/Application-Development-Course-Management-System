
# Backend Engineering Rules

## Purpose

These rules define backend development standards for the AD Portal.

The backend is responsible for business logic, authorization, validation, database operations, external integrations, synchronization, and data integrity.

---

## 1. Backend Architecture

Use a simple layered structure where appropriate:

```text
Request
  ↓
Route
  ↓
Controller
  ↓
Service
  ↓
Database / External API
````

Do not introduce unnecessary architectural layers.

Follow the existing project structure when it is already established.

---

## 2. Routes

Routes should primarily define:

* HTTP method
* Endpoint
* Middleware
* Controller

Avoid placing significant business logic directly inside route definitions.

Prefer:

```text
router.post("/projects/:id/github", auth, submitRepository);
```

over large inline route handlers.

---

## 3. Controllers

Controllers should handle HTTP concerns:

* Reading request data
* Calling application logic
* Returning responses
* Mapping errors to HTTP responses

Avoid placing complex business logic inside controllers.

Prefer moving reusable business logic into services.

---

## 4. Services

Services should contain application and business logic.

Examples:

```text
projectService
githubService
commitService
problemStatementService
vivaService
syncService
```

A service should have a clear responsibility.

Avoid creating a service for every trivial function.

---

## 5. Validation

Validate all important external input on the backend.

Validate:

* Request body
* Query parameters
* Route parameters
* Repository URLs
* IDs
* Configuration values
* External API data where appropriate

Never assume frontend validation is sufficient.

Invalid input should produce a clear client error.

---

## 6. Authentication and Authorization

Authentication determines who the user is.

Authorization determines what the user is allowed to do.

Always enforce authorization on the backend.

For project-related operations, verify resource ownership where required.

For example:

```text
Student A
   ↓
Request Project B
   ↓
Backend checks ownership
   ↓
Reject if unauthorized
```

Never rely on hidden frontend buttons as an authorization mechanism.

---

## 7. Role-Based Access

Respect the application's roles:

```text
Student
Teacher
Administrator
```

Permissions must be enforced server-side.

Students must not gain teacher or administrator capabilities by manipulating requests.

---

## 8. Project Ownership

Every project-related operation must respect project ownership and access rules.

A student must only be able to access projects they are authorized to access.

Never trust a `studentId` supplied by the client without verifying the authenticated user's relationship to that student.

---

## 9. API Design

Use clear REST-style endpoints.

Prefer resource-oriented endpoints such as:

```text
GET    /api/projects
GET    /api/projects/:id
POST   /api/projects/:id/problem-statement
POST   /api/projects/:id/github
GET    /api/projects/:id/commits
GET    /api/projects/:id/timeline
```

Use appropriate HTTP methods and status codes.

Avoid unnecessary endpoints.

---

## 10. Request and Response Structure

API responses should be predictable and consistent.

Responses should clearly communicate:

* Success
* Data
* Error
* Validation failure

Do not expose internal implementation details.

Avoid returning unnecessary database fields.

---

## 11. Error Handling

Backend errors must be handled consistently.

Differentiate between:

* Validation errors
* Authentication errors
* Authorization errors
* Not found errors
* External API failures
* Database failures
* Unexpected server errors

Use appropriate HTTP status codes.

Do not expose:

* Stack traces
* Database internals
* API credentials
* Environment variables
* Internal service details

to clients.

---

## 12. Database Access

Keep database access out of route definitions.

Prefer a consistent database access pattern used throughout the project.

Avoid duplicated database queries when reusable logic already exists.

Always consider:

* Query correctness
* Ownership
* Performance
* Data integrity
* Error handling

---

## 13. Business Rules

Business rules belong on the backend.

Examples:

* A project can have only one selected problem statement.
* Students cannot modify captured commits.
* Students cannot modify viva marks.
* Duplicate commits must not be stored.
* Students cannot access another student's project.

Frontend behavior should reflect these rules, but the backend must enforce them.

---

## 14. GitHub Integration

GitHub communication must happen through the backend.

Never expose GitHub credentials or privileged tokens to the frontend.

The GitHub integration should:

* Validate repositories
* Retrieve required repository information
* Retrieve commits
* Handle API failures
* Respect synchronization rules
* Avoid unnecessary requests

Do not build unnecessary GitHub functionality.

---

## 15. Commit Synchronization

Synchronization should be safe to run repeatedly.

The process should:

```text
Fetch commits
    ↓
Identify existing commits
    ↓
Ignore duplicates
    ↓
Store new commits
    ↓
Update synchronization metadata
```

The synchronization process should be idempotent wherever practical.

Use commit SHA as the primary uniqueness mechanism where appropriate.

---

## 16. Historical Commit Integrity

Captured commits are official historical evaluation evidence.

Once captured, commit records must be treated as immutable.

Students must never be able to:

* Edit commits
* Delete commits
* Change commit dates
* Change commit messages
* Change commit authors
* Create artificial timeline records

Any administrative correction mechanism, if ever required, must be explicitly authorized and audited.

---

## 17. Google Sheets Integration

Google Sheets communication must happen through the backend.

The frontend must never contain Google credentials.

Backend responsibilities include:

* Reading problem statements
* Reading viva marks
* Handling API failures
* Validating returned data
* Managing configuration

Do not expose Google API implementation details to the frontend.

---

## 18. External API Failures

External services can fail.

Handle:

* Timeouts
* Rate limits
* Invalid responses
* Missing resources
* Authentication failures
* Temporary service failures

Return appropriate application-level errors.

Do not allow an external API failure to crash the entire application.

---

## 19. Synchronization Metadata

Track synchronization information where required.

Useful metadata may include:

```text
lastSyncedAt
syncStatus
syncError
```

Do not store unnecessary synchronization data.

---

## 20. Secrets and Environment Variables

Sensitive configuration must come from environment variables or secure configuration.

Examples:

```text
MONGODB_URI
GITHUB_TOKEN
GOOGLE_SHEETS credentials
```

Never hardcode secrets.

Never log secrets.

Never return secrets through an API response.

Never commit real `.env` files.

---

## 21. Logging

Logs should help diagnose problems without exposing sensitive information.

Useful logs include:

* Synchronization started
* Synchronization completed
* Number of commits processed
* External API failure
* Database failure
* Unexpected application error

Never log:

* Passwords
* API tokens
* Private credentials
* Sensitive authentication data

---

## 22. Performance

Prefer simple, efficient database and API operations.

Avoid:

* Unnecessary database queries
* Duplicate external API requests
* N+1 query patterns where avoidable
* Fetching large datasets unnecessarily
* Repeated processing of unchanged data

Do not introduce caching or complex performance infrastructure without a demonstrated need.

---

## 23. Security Boundaries

Treat these as security boundaries:

```text
Client → API
API → Database
API → GitHub
API → Google Sheets
```

Validate and authorize data crossing each boundary.

Never trust:

* Client-provided IDs
* Client-provided roles
* Client-provided ownership
* External API data without validation
* Frontend-only restrictions

---

## 24. Database Transactions

Use transactions when multiple related database operations must succeed or fail together.

Do not use transactions unnecessarily for independent operations.

---

## 25. Backend Dependencies

Before adding a dependency:

1. Check existing dependencies.
2. Check whether native functionality is sufficient.
3. Confirm the dependency solves a real requirement.
4. Keep the dependency scope justified.

Do not introduce large libraries for trivial functionality.

---

## 26. Backend Testing

Prioritize testing for:

* Business rules
* Authorization
* Validation
* Project ownership
* Repository submission
* Commit synchronization
* Duplicate prevention
* Historical commit integrity
* External integration failure handling

Security-sensitive backend behavior should not rely solely on frontend testing.

---

## 27. Backend Completion Checklist

Before completing backend work, verify:

* Input is validated.
* Authorization is enforced.
* Resource ownership is checked.
* Business rules are enforced server-side.
* Errors are handled.
* Sensitive information is protected.
* Database operations are correct.
* External API failures are handled.
* Duplicate commits are prevented.
* Historical commit integrity is preserved.
* Relevant tests/checks pass.
* No unrelated backend behavior was changed.

```
```
