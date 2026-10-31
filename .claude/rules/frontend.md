### `.claude/rules/frontend.md`

````markdown
# Frontend Engineering Rules

## Purpose

These rules define frontend development standards for ADCMS.

The frontend should be clean, maintainable, responsive, accessible, and consistent with the product requirements.

---

## 1. Before Changing Frontend Code

Before modifying a component:

1. Inspect the existing component.
2. Check related components and shared UI.
3. Check existing styling patterns.
4. Check existing state management.
5. Check existing API usage.
6. Reuse existing components and utilities where appropriate.

Do not introduce a new pattern when an established project pattern already exists.

---

## 2. Component Design

Components should have clear responsibilities.

Prefer:

```text
ProjectDashboard
CommitTimeline
ProblemStatementCard
RepositorySection
VivaMarks
````

Avoid large components that handle:

* API calls
* Complex business logic
* State management
* Data transformation
* UI rendering

all in one file.

Extract logic when the component becomes difficult to understand.

Do not split every small piece of JSX into a separate component without a clear benefit.

---

## 3. Reusability

Create reusable components when the same UI or behavior appears multiple times.

Examples:

```text
Button
Modal
Badge
Card
Table
EmptyState
LoadingState
```

Avoid premature generic components.

A component should be reusable because there is a real reuse case, not because it theoretically could be reused.

---

## 4. State Management

Keep state as close as possible to where it is used.

Prefer:

* Local component state for local UI state
* Shared state only when multiple parts of the application genuinely need it
* Server/API data handled through the project's established data-fetching approach

Do not introduce global state for simple local state.

Do not duplicate the same source of truth across multiple states.

---

## 5. API Communication

Keep API communication separate from presentation logic where practical.

Avoid scattering raw API requests throughout many components.

Prefer a consistent structure such as:

```text
components/
hooks/
services/
```

depending on the existing project architecture.

Handle:

* Loading
* Success
* Empty
* Error

states explicitly.

---

## 6. Data Handling

Do not modify server data merely to make it convenient for rendering unless the transformation is clearly required.

Keep data transformations predictable.

Avoid deeply nested transformation logic inside JSX.

Prefer preparing data before rendering.

---

## 7. Forms

Forms should:

* Validate user input
* Display useful validation errors
* Prevent invalid submissions
* Show submission/loading states
* Handle API errors
* Provide clear success feedback

Do not rely only on frontend validation for security or business rules.

Backend validation remains authoritative.

---

## 8. Loading States

Every meaningful asynchronous UI operation should have an appropriate loading state.

Examples:

```text
Loading projects...
Loading commits...
Loading problem statements...
Syncing repository...
Loading viva marks...
```

Avoid unnecessary full-page loading states when only a small section is loading.

Prefer localized loading indicators where practical.

---

## 9. Empty States

Empty states should explain what is missing and what the user can do next.

Examples:

```text
No repository submitted yet.

No commits have been synchronized yet.

Viva marks have not been published yet.

No problem statements are currently available.
```

Avoid blank screens.

---

## 10. Error States

Errors should be understandable to users.

Prefer:

```text
Unable to load project data.
Please try again.
```

Instead of exposing:

```text
MongoServerSelectionError...
```

Technical details should remain in appropriate logs rather than the user interface.

---

## 11. Accessibility

Use semantic HTML wherever possible.

Examples:

```text
button
nav
main
header
section
form
label
table
```

Interactive elements must be keyboard accessible.

Inputs must have associated labels.

Do not use clickable `div` elements when a semantic interactive element is appropriate.

Maintain sufficient visual contrast.

---

## 12. Responsive Design

The application should work well across:

* Desktop
* Laptop
* Tablet

Prioritize the primary desktop experience while ensuring layouts do not break at smaller widths.

Avoid fixed dimensions that unnecessarily prevent responsive behavior.

Prefer flexible layouts using appropriate CSS techniques.

---

## 13. Styling

Use the project's existing styling system consistently.

For Tailwind:

* Prefer existing utility patterns.
* Reuse established spacing and typography conventions.
* Avoid arbitrary values when existing design tokens are sufficient.
* Keep class names understandable.

Do not introduce another styling framework without a documented reason.

---

## 14. Visual Consistency

Maintain consistency across:

* Typography
* Spacing
* Colors
* Borders
* Radius
* Shadows
* Buttons
* Forms
* Tables
* Cards
* Status indicators

A new component should look like it belongs to the existing application.

---

## 15. Product Visual Language

ADCMS should feel:

* Academic
* Professional
* Technical
* Trustworthy
* Mature

Avoid:

* Neon interfaces
* Glassmorphism
* Excessive gradients
* Excessive rounded containers
* Heavy shadows
* Futuristic effects
* Gaming aesthetics
* Generic AI-dashboard styling

Visual design should support usability rather than compete with the content.

---

## 16. Color Usage

Use the documented product colors consistently.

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

Use semantic colors carefully for:

* Success
* Warning
* Error
* Informational states

Do not introduce unrelated dominant colors.

---

## 17. Typography

Maintain a clear hierarchy:

```text
Page Title
Section Title
Card Title
Body
Secondary Information
Metadata
```

Avoid oversized marketing-style typography.

Typography should prioritize readability.

---

## 18. Navigation

Navigation should be predictable and consistent.

The sidebar should clearly communicate:

```text
Dashboard

Projects
  Major Project
  Minor Project 1
  Minor Project 2
  Minor Project 3

Viva
```

Clearly indicate the active section.

Do not hide important navigation behind unnecessary interactions.

---

## 19. Tables and Data

Use tables when users need to compare structured records.

Examples:

* Students
* Projects
* Commits
* Viva records

Tables should provide:

* Clear headers
* Readable spacing
* Appropriate alignment
* Responsive behavior where necessary
* Useful empty states

Do not turn every dataset into a card layout.

---

## 20. Commit and Code Views

Commit information should prioritize readability.

Display relevant information such as:

* Commit message
* Author
* Date
* Files changed
* Additions
* Deletions
* Repository link

Code should use a readable code-viewing format.

Do not build unnecessary GitHub-like functionality.

---

## 21. Modals and Dialogs

Use dialogs only when the action genuinely benefits from focused interaction.

Examples:

* Repository submission
* Confirmation of important actions
* Detailed commit information

Avoid nesting multiple dialogs.

Important destructive or irreversible actions should require appropriate confirmation.

---

## 22. Animation

Keep animation subtle.

Allowed:

* Hover transitions
* Button transitions
* Sidebar transitions
* Loading indicators
* Small state transitions

Avoid:

* Floating elements
* Parallax
* Particle effects
* Animated gradients
* Excessive page transitions
* Decorative animation without functional value

**Exception: viva screens and staff (admin) pages use Framer Motion** (approved 2026-10-31). Rules for it:

* Only staff pages (wrapped in `components/AdminShell.jsx`) and the student "Your Viva" panel use it. All are lazy-loaded, so Framer Motion never enters the main bundle students download. Student-facing pages other than "Your Viva" keep the CSS-only style.
* Staff pages share `components/adminUi.jsx` (class presets, `AdminStat`, `Skeleton`, `EmptyPanel`) and `AdminShell` (header, sliding section nav, page title).
* Always-visible pieces (navbar viva badge, Join button, info tip) stay CSS-only for the same reason.
* Go through `components/VivaMotion.jsx`: `VivaMotionProvider` (LazyMotion with on-demand features, `reducedMotion="user"`), the shared easing/spring presets, `Segmented`, `MotionModal`, `SwapPresence`. Use `m.*`, not `motion.*`.
* Motion stays short and settled (about 150–320 ms, no bounce), and is used for state changes such as selection, swapping content, dialogs and expanding sections. Never for decoration.

---

## 23. Performance

Avoid unnecessary frontend work.

Consider:

* Unnecessary re-renders
* Large lists
* Duplicate API requests
* Excessive client-side computation
* Unnecessary state updates
* Large bundles

Do not prematurely optimize.

Measure or identify a real problem before introducing complex optimization techniques.

---

## 24. Security

Never trust frontend restrictions as security boundaries.

The frontend may hide unavailable actions for usability, but the backend must enforce:

* Authorization
* Ownership
* Permissions
* Business rules
* Data integrity

Never expose secrets or privileged credentials in frontend code.

---

## 25. Frontend Testing

Meaningful frontend behavior should be testable.

Prioritize testing:

* Important user workflows
* Forms
* Validation
* Critical state changes
* Error states
* Project selection
* Repository submission
* Commit/timeline rendering

Do not create tests solely for trivial markup.

---

## 26. Completion Checklist

Before completing a frontend task, verify:

* The requested behavior works.
* Existing behavior remains intact.
* Loading states are handled.
* Error states are handled.
* Empty states are handled where relevant.
* Responsive behavior is reasonable.
* Accessibility has been considered.
* Existing UI patterns are followed.
* No unnecessary dependencies were introduced.
* No unrelated UI was changed.

```
```
