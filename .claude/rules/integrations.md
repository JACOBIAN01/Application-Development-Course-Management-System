## `.claude/rules/integration.md`

````markdown
# External Integration Rules

## Purpose

These rules define how AD Portal should interact with external services, primarily GitHub and Google Sheets.

External integrations must be reliable, secure, predictable, and isolated from core application logic.

---

## 1. Supported Integrations

The application currently integrates with:

- GitHub
- Google Sheets

Do not introduce additional external services unless required by the product requirements.

---

## 2. Integration Architecture

External APIs should be accessed through dedicated backend integration modules/services.

Prefer:

```text
Application Logic
       ↓
Integration Service
       ↓
External API
````

Avoid calling GitHub or Google Sheets directly from:

* React components
* Frontend code
* Database models
* Unrelated backend modules

---

## 3. GitHub Integration

GitHub is used for:

* Repository validation
* Repository information
* Commit retrieval
* Project development history

All GitHub communication must happen on the backend.

Never expose GitHub credentials or privileged tokens to the frontend.

---

## 4. GitHub Repository Validation

When a student submits a repository:

1. Validate the URL format.
2. Extract the required repository information.
3. Verify the repository where required.
4. Store the required repository reference.
5. Return a clear success or failure response.

Do not assume that a syntactically valid URL represents a valid repository.

---

## 5. GitHub Commit Synchronization

Synchronization should:

```text
Identify repository
       ↓
Request commits
       ↓
Validate response
       ↓
Check existing commits
       ↓
Store only new commits
       ↓
Update synchronization metadata
```

The process should be safe to execute repeatedly.

Duplicate commits must not be created.

---

## 6. GitHub API Failures

Handle common GitHub failures such as:

* Repository not found
* Unauthorized access
* Rate limiting
* Invalid response
* Network failure
* Timeout
* Temporary GitHub failure

Do not expose raw GitHub API errors to users.

Convert them into meaningful application-level errors.

---

## 7. GitHub Rate Limits

Respect GitHub API rate limits.

Avoid unnecessary API calls.

Do not repeatedly fetch unchanged data when the application does not require it.

Where appropriate, use synchronization metadata to avoid unnecessary work.

Do not introduce aggressive polling.

---

## 8. Synchronization Frequency

The supported synchronization frequencies are:

```text
Once per week
Twice per week
Three times per week
```

The configured frequency should be controlled by the backend.

Do not allow students to bypass synchronization rules through frontend requests.

---

## 9. Synchronization Safety

A synchronization operation must not:

* Delete historical commits
* Modify existing captured commit records
* Create duplicate commits
* Create artificial timeline records

Previously captured commits must remain intact.

---

## 10. Google Sheets Integration

Google Sheets is used for:

* Problem statements
* Viva marks

All Google Sheets access must happen through the backend.

The frontend must never communicate directly with Google Sheets using privileged credentials.

---

## 11. Problem Statement Retrieval

When retrieving problem statements:

1. Request data from the configured Google Sheet.
2. Validate the returned structure.
3. Transform it into the application's expected format.
4. Return only required information to the frontend.

Do not expose Google Sheets implementation details to clients.

---

## 12. Viva Marks Retrieval

Viva marks are read from Google Sheets.

The application should:

* Retrieve the latest available marks.
* Validate the returned data.
* Map marks to the correct student/project where required.
* Display unpublished marks as `Not Evaluated`.

Students must never be able to modify viva marks through the application.

---

## 13. External Data Validation

Never blindly trust external API responses.

Validate:

* Required fields
* Data types
* Identifiers
* URLs
* Dates
* Expected structure

If external data is malformed, handle the failure safely.

Do not allow malformed external data to corrupt application data.

---

## 14. Credentials

External service credentials must be stored securely.

Use environment variables or secure configuration.

Never place credentials in:

* Source code
* Frontend bundles
* Git repositories
* Documentation
* Logs
* API responses

---

## 15. Timeouts

External requests should have reasonable timeout behavior.

Do not allow a slow external service to indefinitely block an application request.

Handle timeout failures gracefully.

---

## 16. Retries

Retries may be used for temporary failures where appropriate.

Retry only when:

* The operation is safe to repeat.
* The failure is likely temporary.
* Retrying will not create duplicate data.

Do not blindly retry authentication, validation, or permanent errors.

---

## 17. Idempotency

Integration operations should be idempotent where practical.

Running the same synchronization operation multiple times should not produce:

* Duplicate commits
* Duplicate repositories
* Duplicate timeline records
* Corrupted state

---

## 18. Error Isolation

An external integration failure should not unnecessarily crash unrelated application functionality.

For example:

```text
GitHub unavailable
        ↓
GitHub-related operation fails
        ↓
Existing project dashboard remains usable
```

Handle failures at the integration boundary.

---

## 19. Logging

Log useful integration events such as:

```text
GitHub synchronization started
GitHub synchronization completed
New commits captured
GitHub API failure
Google Sheets retrieval failed
```

Do not log:

* Access tokens
* API keys
* Passwords
* Private credentials
* Sensitive request headers

---

## 20. Integration Configuration

Keep external service configuration centralized.

Examples:

```text
GITHUB_TOKEN
GITHUB_API_URL
GOOGLE_SHEETS configuration
GOOGLE credentials
```

Do not scatter configuration values throughout the codebase.

---

## 21. Dependency Isolation

External API-specific code should remain isolated from business logic where practical.

For example:

```text
projectService
      ↓
githubService
      ↓
GitHub API
```

The project service should not need to know low-level GitHub HTTP implementation details.

---

## 22. Testing Integrations

Integration-related testing should cover:

* Successful API responses
* Invalid responses
* Authentication failures
* Missing resources
* Rate limits
* Network failures
* Timeouts
* Duplicate synchronization
* Malformed external data

Tests should not depend unnecessarily on live production credentials or external services.

Use mocks or controlled test environments where appropriate.

---

## 23. Integration Completion Checklist

Before completing integration work, verify:

* External API access occurs only through the backend.
* Credentials are protected.
* Inputs and external responses are validated.
* Failures are handled gracefully.
* Timeouts are considered.
* Retries are safe.
* Synchronization is idempotent.
* Duplicate data cannot be created.
* Historical commit records remain immutable.
* No unnecessary external API calls are introduced.
* Relevant tests/checks pass.

```
```
