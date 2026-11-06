import { useState } from "react";
import { Link } from "react-router-dom";
import StatusBadge from "./StatusBadge";
import DeadlineBadge from "./DeadlineBadge";
import ProjectProgressSteps from "./ProjectProgressSteps";
import { getExecutableDownloadUrl } from "../api/projects";

const EXECUTABLE_PROJECT_TYPES = ["Desktop Application", "Mobile Application"];
const EXECUTABLE_EXTENSION_BY_TYPE = {
  "Desktop Application": ".dmg",
  "Mobile Application": ".apk",
};

function GitHubIcon({ className }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

const formatShortDate = (value) =>
  new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// Who last selected the problem statement and when, as a compact badge. When
// the statement has been changed, the badge expands into the full log.
function ProblemStatementBadge({ problemStatement }) {
  const { history, selectedBy, selectedAt } = problemStatement;
  const badgeClassName =
    "inline-flex items-center rounded-full border border-surface-border bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-ink-muted";
  const label = `${selectedBy ? `Selected by ${selectedBy}` : "Selected"} · ${formatShortDate(selectedAt)}`;

  if (history.length < 2) {
    return <span className={badgeClassName}>{label}</span>;
  }

  return (
    <details className="text-xs text-ink-muted">
      <summary className={`${badgeClassName} cursor-pointer list-none hover:text-ink`}>
        {label} · {history.length - 1} {history.length === 2 ? "change" : "changes"}
      </summary>
      <ol className="mt-1.5 space-y-1 border-l border-surface-border pl-3">
        {[...history].reverse().map((entry) => (
          <li key={`${entry.selectedAt}-${entry.title}`}>
            <span className="text-ink">{entry.title}</span>
            <span className="block text-[11px]">
              {entry.selectedBy ? `${entry.selectedBy} · ` : ""}
              {formatShortDate(entry.selectedAt)}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}

function GitHubProfileLink({ username, className = "" }) {
  return (
    <a
      href={`https://github.com/${username}`}
      target="_blank"
      rel="noreferrer"
      aria-label={`@${username} on GitHub`}
      title={`@${username} on GitHub`}
      className={`inline-flex items-center gap-1 text-ink-muted transition-colors hover:text-accent ${className}`}
    >
      <GitHubIcon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">@{username}</span>
    </a>
  );
}

// Inline "Add/Change your GitHub account" control for the viewer's own row
// in the team member list - kept local to this file since it's only ever
// used here, and used to attribute the shared repo's commits back to the
// right person (see teamService.updateMyGithubUsername).
function GithubAccountField({ member, onSave }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(member.githubUsername || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(value.trim());
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <span className="flex shrink-0 items-center gap-2 text-xs">
        {member.githubUsername && <GitHubProfileLink username={member.githubUsername} className="font-medium" />}
        <button onClick={() => setEditing(true)} className="font-medium text-accent hover:underline">
          {member.githubUsername ? "Change" : "Add your GitHub account"}
        </button>
      </span>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex shrink-0 items-center gap-1">
      <input
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="GitHub username"
        autoFocus
        className="w-32 rounded border border-surface-border px-1.5 py-0.5 text-xs text-ink focus:border-accent focus:outline-none"
      />
      <button
        type="submit"
        disabled={saving || !value.trim()}
        className="text-xs font-medium text-accent hover:underline disabled:cursor-not-allowed disabled:text-ink-muted"
      >
        {saving ? "Saving..." : "Save"}
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </form>
  );
}

function ProjectCard({
  project,
  onSelectProblemStatement,
  problemStatementLocked,
  onSubmitRepository,
  onSubmitAiChatHistoryLink,
  onSubmitExecutable,
  onSubmitBuildLink,
  onSubmitSubmissionLink,
  deadline,
  adminActions,
  majorProjectMode,
  currentUserId,
  onUpdateGithubUsername,
  onSubmitTeamRepository,
}) {
  const isTeamProject = project.type === "Major Project" && majorProjectMode === "group";
  return (
    <div className="flex h-full flex-col rounded-lg border border-surface-border bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 flex-1 text-base font-semibold tracking-tight text-ink">{project.type}</h3>
        <div className="flex shrink-0 items-center gap-2">
          <DeadlineBadge deadline={deadline} submitted={Boolean(project.repository)} />
          <StatusBadge status={project.status} />
        </div>
      </div>

      <ProjectProgressSteps status={project.status} />

      <div className="mt-4 flex flex-1 flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
        <div className="w-full space-y-5 lg:w-auto lg:max-w-xl">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Problem Statement</p>
            <div className="mt-1.5">
              {project.problemStatement ? (
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm text-ink-muted">{project.problemStatement.title}</p>
                    {project.problemStatement.canChange && onSelectProblemStatement && (
                      <button
                        onClick={() => onSelectProblemStatement(project)}
                        disabled={problemStatementLocked || Boolean(project.problemStatement.nextChangeAt)}
                        title={
                          project.problemStatement.nextChangeAt
                            ? `You can change again after ${new Date(project.problemStatement.nextChangeAt).toLocaleString()}`
                            : undefined
                        }
                        className="shrink-0 text-xs font-medium text-accent hover:underline disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline"
                      >
                        Change
                      </button>
                    )}
                  </div>
                  <ProblemStatementBadge problemStatement={project.problemStatement} />
                  {project.problemStatement.canChange && project.problemStatement.nextChangeAt && (
                    <p className="text-xs text-ink-muted">
                      Can be changed again after {new Date(project.problemStatement.nextChangeAt).toLocaleString()}.
                    </p>
                  )}
                </div>
              ) : onSelectProblemStatement ? (
                <button
                  onClick={() => onSelectProblemStatement(project)}
                  disabled={problemStatementLocked}
                  className="inline-block rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors duration-150 ease-apple hover:bg-accent/90 disabled:cursor-not-allowed disabled:bg-surface-border disabled:text-ink-muted"
                >
                  Select Problem Statement
                </button>
              ) : (
                <p className="text-sm text-ink-muted">No problem statement selected yet</p>
              )}

              {problemStatementLocked && onSelectProblemStatement && (
                <p className="mt-1 text-xs text-warning">
                  Resolve the warning above before selecting a problem statement.{" "}
                  <Link to="/profile" className="font-medium text-accent hover:underline">
                    Go to Profile →
                  </Link>
                </p>
              )}
            </div>
          </div>

          {isTeamProject && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Team</p>
              <div className="mt-1.5">
                {project.team ? (
                  <ul className="space-y-1">
                    {project.team.members.map((member) => (
                      <li key={member.id} className="flex items-center gap-3 text-xs text-ink-muted">
                        <span
                          className={`inline-flex w-36 shrink-0 items-center gap-1 truncate rounded-full border px-2.5 py-1 text-xs font-medium ${
                            member.id === currentUserId
                              ? "border-accent/20 bg-accent/10 text-accent"
                              : "border-surface-border bg-surface-light text-ink"
                          }`}
                        >
                          <span className="truncate">
                            {member.name}
                            {member.id === currentUserId && " · You"}
                          </span>
                        </span>
                        {member.id === currentUserId && onUpdateGithubUsername ? (
                          <GithubAccountField
                            member={member}
                            onSave={(username) => onUpdateGithubUsername(project, username)}
                          />
                        ) : member.githubUsername ? (
                          <GitHubProfileLink username={member.githubUsername} />
                        ) : (
                          <span>No GitHub account yet</span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : project.pendingGroup ? (
                  <>
                    <p className="text-sm text-ink-muted">
                      Waiting for all of {project.pendingGroup.groupName}'s members to register before your team is
                      formed.
                    </p>
                    <ul className="mt-1 space-y-1">
                      {project.pendingGroup.members.map((member) => (
                        <li key={member.name} className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                          <span>{member.name}</span>
                          <span className={member.registered ? "text-success" : "text-ink-muted"}>
                            {member.registered ? "Registered" : "Not registered yet"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-sm text-ink-muted">Team not yet assigned</p>
                )}
              </div>
            </div>
          )}

          {(!isTeamProject || project.team) && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Repository</p>
              <div className="mt-1.5">
                {project.repository ? (
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={project.repository.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-sm text-accent hover:underline"
                    >
                      {project.repository.url.replace("https://github.com/", "")}
                    </a>
                    {project.repository.canChange && (isTeamProject ? onSubmitTeamRepository : onSubmitRepository) && (
                      <button
                        onClick={() =>
                          isTeamProject ? onSubmitTeamRepository(project) : onSubmitRepository(project)
                        }
                        className="shrink-0 text-xs font-medium text-accent hover:underline"
                      >
                        Change
                      </button>
                    )}
                  </div>
                ) : (isTeamProject ? onSubmitTeamRepository : onSubmitRepository) ? (
                  <button
                    onClick={() => (isTeamProject ? onSubmitTeamRepository(project) : onSubmitRepository(project))}
                    className="inline-block rounded-md border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
                  >
                    Submit Repository
                  </button>
                ) : (
                  <p className="text-sm text-ink-muted">No repository submitted yet</p>
                )}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">AI Chat History</p>
            <div className="mt-1.5">
              {project.aiChatHistoryLink ? (
                <div className="flex items-start justify-between gap-2">
                  <a
                    href={project.aiChatHistoryLink.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-sm text-accent hover:underline"
                  >
                    AI Chat History Link
                  </a>
                  {onSubmitAiChatHistoryLink && (
                    <button
                      onClick={() => onSubmitAiChatHistoryLink(project)}
                      className="shrink-0 text-xs font-medium text-accent hover:underline"
                    >
                      Update
                    </button>
                  )}
                </div>
              ) : onSubmitAiChatHistoryLink ? (
                <button
                  onClick={() => onSubmitAiChatHistoryLink(project)}
                  className="inline-block rounded-md border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
                >
                  Submit AI Chat History Link
                </button>
              ) : (
                <p className="text-sm text-ink-muted">No AI chat history link submitted yet</p>
              )}
            </div>
          </div>

          {EXECUTABLE_PROJECT_TYPES.includes(project.type) && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Executable</p>
              <div className="mt-1.5">
                {project.executable ? (
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={getExecutableDownloadUrl(project.id)}
                      className="block truncate text-sm text-accent hover:underline"
                    >
                      {project.executable.filename}
                    </a>
                    {onSubmitExecutable && (
                      <button
                        onClick={() => onSubmitExecutable(project)}
                        className="shrink-0 text-xs font-medium text-accent hover:underline"
                      >
                        Replace
                      </button>
                    )}
                  </div>
                ) : onSubmitExecutable ? (
                  <button
                    onClick={() => onSubmitExecutable(project)}
                    className="inline-block rounded-md border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
                  >
                    Submit Executable ({EXECUTABLE_EXTENSION_BY_TYPE[project.type]})
                  </button>
                ) : (
                  <p className="text-sm text-ink-muted">No executable submitted yet</p>
                )}
              </div>
            </div>
          )}

          {project.type === "Major Project" && (!isTeamProject || project.team) && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Submission Link</p>
              <div className="mt-1.5">
                {project.submissionLink ? (
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={project.submissionLink.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-sm text-accent hover:underline"
                    >
                      {project.submissionLink.url}
                    </a>
                    {onSubmitSubmissionLink && (
                      <button
                        onClick={() => onSubmitSubmissionLink(project)}
                        className="shrink-0 text-xs font-medium text-accent hover:underline"
                      >
                        Update
                      </button>
                    )}
                  </div>
                ) : onSubmitSubmissionLink ? (
                  <button
                    onClick={() => onSubmitSubmissionLink(project)}
                    className="inline-block rounded-md border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
                  >
                    Submit Submission Link
                  </button>
                ) : (
                  <p className="text-sm text-ink-muted">No submission link submitted yet</p>
                )}
              </div>
            </div>
          )}

          {EXECUTABLE_PROJECT_TYPES.includes(project.type) && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Build Link</p>
              <div className="mt-1.5">
                {project.buildLink ? (
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={project.buildLink.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-sm text-accent hover:underline"
                    >
                      {project.buildLink.url}
                    </a>
                    {onSubmitBuildLink && (
                      <button
                        onClick={() => onSubmitBuildLink(project)}
                        className="shrink-0 text-xs font-medium text-accent hover:underline"
                      >
                        Update
                      </button>
                    )}
                  </div>
                ) : onSubmitBuildLink ? (
                  <button
                    onClick={() => onSubmitBuildLink(project)}
                    className="inline-block rounded-md border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
                  >
                    Submit Build Link
                  </button>
                ) : (
                  <p className="text-sm text-ink-muted">No build link submitted yet</p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="w-full space-y-4 border-t border-surface-border pt-4 lg:w-56 lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">At a Glance</p>
          <dl className="space-y-4">
            <div>
              <dt className="text-xs text-ink-muted">Repository</dt>
              <dd className="mt-0.5 text-sm font-medium text-ink">{project.repository ? "Submitted" : "Not submitted"}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Commits</dt>
              <dd className="mt-0.5 text-sm font-medium text-ink">{project.commitCount}</dd>
            </div>
            {project.repository && (
              <div>
                <dt className="text-xs text-ink-muted">Last Synced</dt>
                <dd className="mt-0.5 text-xs text-ink-muted">
                  {project.lastSyncStatus === "error" ? (
                    <span className="text-danger">Unable to synchronize repository.</span>
                  ) : project.lastSyncedAt ? (
                    new Date(project.lastSyncedAt).toLocaleString()
                  ) : (
                    "Not yet synchronized — synced automatically by the platform on the configured schedule, no action needed"
                  )}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {adminActions && (
        <div className="mt-3 border-t border-surface-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Admin Actions</p>
          <div className="mt-2 flex flex-wrap gap-3">{adminActions}</div>
        </div>
      )}

      <Link
        to={`/projects/${project.id}`}
        className="mt-4 block border-t border-surface-border pt-3 text-sm text-accent hover:underline"
      >
        View Details →
      </Link>
    </div>
  );
}

export default ProjectCard;
