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
      <button
        onClick={() => setEditing(true)}
        className="shrink-0 text-xs font-medium text-accent hover:underline"
      >
        {member.githubUsername ? `@${member.githubUsername} · Change` : "Add your GitHub account"}
      </button>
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
          <DeadlineBadge deadline={deadline} />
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
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-ink-muted">{project.problemStatement.title}</p>
                  {project.problemStatement.canChange && onSelectProblemStatement && (
                    <button
                      onClick={() => onSelectProblemStatement(project)}
                      disabled={problemStatementLocked}
                      className="shrink-0 text-xs font-medium text-accent hover:underline disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline"
                    >
                      Change
                    </button>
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
                      <li key={member.id} className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${
                            member.id === currentUserId
                              ? "border-accent/20 bg-accent/10 text-accent"
                              : "border-surface-border bg-surface-light text-ink"
                          }`}
                        >
                          {member.name}
                          {member.id === currentUserId && " · You"}
                        </span>
                        {member.id === currentUserId && onUpdateGithubUsername ? (
                          <GithubAccountField
                            member={member}
                            onSave={(username) => onUpdateGithubUsername(project, username)}
                          />
                        ) : (
                          <span>{member.githubUsername ? `@${member.githubUsername}` : "No GitHub account yet"}</span>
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
