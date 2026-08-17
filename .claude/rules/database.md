## `.claude/rules/database.md`

````markdown
# Database Engineering Rules

## Purpose

These rules define database development standards for the AD Portal.

The database must preserve data integrity, support the documented product requirements, and remain simple and maintainable.

---

## 1. Database Responsibility

MongoDB stores application-owned persistent data such as:

- Users
- Projects
- Selected problem statements
- GitHub repositories
- Captured commits
- Project status
- Synchronization metadata
- Application settings

Do not store data in MongoDB simply because it exists in an external system.

Store only the external data required by the application.

---

## 2. Before Changing the Data Model

Before modifying a schema or collection:

1. Inspect the existing model.
2. Search for all usages.
3. Identify related API endpoints.
4. Identify affected frontend consumers.
5. Check existing data relationships.
6. Consider migration or compatibility requirements.
7. Make the smallest necessary change.

Do not change database structures casually.

---

## 3. Data Model

Keep relationships clear and understandable.

Core entities include:

```text
User
Project
Commit
Settings
````

Additional entities may be introduced only when justified by product requirements or a clear architectural need.

Avoid unnecessary collections.

---

## 4. Project Ownership

Projects must have a clear relationship to their student/owner.

Every project-related database operation must respect ownership rules.

The database model should make it possible to determine:

```text
Which student owns this project?
Which project does this commit belong to?
Which repository belongs to this project?
```

Do not rely on frontend state to determine ownership.

---

## 5. Data Integrity

Database constraints and application logic should work together to protect important business rules.

Important rules include:

* A student has exactly four project slots.
* A project has one selected problem statement.
* A project can have its submitted repository.
* Captured commits must not be duplicated.
* Captured commits are historical records.
* Historical commit records must remain immutable.

---

## 6. Commit Uniqueness

GitHub commit SHA should be treated as the primary uniqueness identifier wherever appropriate.

A duplicate synchronization must not create duplicate commit records.

Prefer database-level uniqueness where supported.

Do not rely only on application-level checks such as:

```text id="0l7s4n"
if (!existingCommit) {
    createCommit();
}
```

when a database uniqueness constraint can provide an additional integrity guarantee.

---

## 7. Historical Commit Records

Captured commits represent official project evaluation evidence.

Treat captured commit records as immutable.

Normal application operations must never allow students to:

* Edit commits
* Delete commits
* Change commit metadata
* Change commit dates
* Change commit messages
* Create artificial commit records

Historical records should remain available even if the original GitHub resource later changes or disappears.

---

## 8. External Data

Problem statements and viva marks originate from Google Sheets.

GitHub provides repository and commit information.

External data should be stored only when the application needs a persistent snapshot or reference.

Clearly distinguish:

```text
Application-owned data
```

from:

```text
External-source data
```

Do not create unnecessary duplicated copies of external data.

---

## 9. Timestamps

Important records should use consistent timestamps where required.

Examples:

```text
createdAt
updatedAt
lastSyncedAt
```

Use a consistent timezone strategy throughout the application.

Do not manually construct timestamps when the database or application framework can reliably manage them.

---

## 10. Null and Optional Data

Use optional fields intentionally.

Do not store meaningless placeholder values such as:

```text
""
"N/A"
"unknown"
"0"
```

when the field should actually be absent or null.

The application should clearly distinguish between:

* Missing
* Not yet available
* Empty
* Zero
* Invalid

---

## 11. Schema Validation

Validate important data before persistence.

Examples:

* User identifiers
* Project identifiers
* Repository URLs
* Commit SHA
* Project type
* Project status
* Synchronization configuration

Database-level validation should be used where appropriate.

Application-level validation should still be performed before database operations.

---

## 12. Project Types

The four project slots are:

```text
Major Project
Minor Project 1
Minor Project 2
Minor Project 3
```

Project type values should be represented consistently.

Do not create multiple representations of the same project type.

---

## 13. Project Status

Use the documented project statuses:

```text
Not Started
Problem Selected
Repository Submitted
In Progress
Completed
```

Do not introduce additional statuses without a documented requirement.

Avoid storing arbitrary status strings.

---

## 14. Indexes

Add indexes when they support real query patterns.

Potential indexed fields may include:

```text
userId
projectId
commitSha
repositoryId
createdAt
```

Only create indexes that have a meaningful query or uniqueness purpose.

Avoid excessive indexes because they increase storage and write overhead.

---

## 15. Query Design

Database queries should:

* Request only required data where practical.
* Use appropriate indexes.
* Avoid unnecessary repeated queries.
* Respect ownership and authorization requirements.
* Avoid fetching large datasets unnecessarily.

Do not optimize prematurely.

Measure or identify a real query problem before introducing complex database optimization.

---

## 16. Relationships

Maintain clear relationships between:

```text
User
  ↓
Project
  ↓
Repository
  ↓
Commit
```

A commit should be traceable to the correct project.

A project should be traceable to the correct student.

Do not create ambiguous relationships.

---

## 17. Atomic Operations

Use atomic database operations where appropriate.

When multiple related writes must succeed together, consider a transaction or equivalent safe operation.

Do not use transactions for independent operations without a clear reason.

---

## 18. Updates

Updates should modify only the fields that are intentionally changing.

Avoid replacing entire documents when a targeted update is sufficient.

Be particularly careful with historical records.

Do not accidentally overwrite immutable fields.

---

## 19. Deletes

Deletion must be treated carefully.

Never allow normal student workflows to delete:

* Captured commits
* Historical timeline records
* Viva marks
* Other evaluation evidence

Before implementing deletion, determine whether the product actually requires deletion.

Prefer deactivation or controlled lifecycle states when historical data must be preserved.

---

## 20. Migrations and Existing Data

When changing an existing schema:

1. Identify existing records affected.
2. Determine whether old records remain compatible.
3. Plan required migration or backfill.
4. Avoid silently breaking existing data.
5. Verify the application against existing records.

Do not assume the database contains only newly created data.

---

## 21. Sensitive Data

Do not store sensitive information unless required.

Protect:

* Authentication data
* Credentials
* Tokens
* Private configuration
* Personal information

Never store secrets in plaintext unless the architecture explicitly requires it and appropriate protection is applied.

---

## 22. Database Errors

Database errors should be handled at the backend boundary.

Do not expose raw MongoDB errors to users.

Convert internal database failures into safe application-level errors.

Log useful diagnostic information without exposing secrets.

---

## 23. Performance

Prefer simple and predictable database operations.

Avoid:

* N+1 queries
* Unnecessary full-collection scans
* Repeated identical queries
* Fetching unused fields
* Unbounded large result sets

Use pagination where datasets can reasonably become large.

Do not introduce caching unless there is a demonstrated need.

---

## 24. Database Configuration

Database connection configuration must come from environment variables.

Never hardcode:

* Database URLs
* Passwords
* Credentials
* Connection secrets

Example:

```text
MONGODB_URI
```

Real credentials must never be committed.

---

## 25. Testing

Database-related tests should prioritize:

* Data creation
* Data retrieval
* Ownership
* Uniqueness
* Business constraints
* Commit deduplication
* Historical record integrity
* Invalid input
* Database failure handling

Test important constraints rather than every trivial database operation.

---

## 26. Completion Checklist

Before completing database work, verify:

* The data model remains consistent.
* Ownership relationships are correct.
* Important business rules are enforced.
* Duplicate commits cannot be created.
* Historical records remain immutable.
* Required indexes exist.
* Queries are appropriate.
* Sensitive data is protected.
* Existing data is not unnecessarily broken.
* Relevant tests/checks pass.
* No unnecessary database complexity was introduced.

```
```
