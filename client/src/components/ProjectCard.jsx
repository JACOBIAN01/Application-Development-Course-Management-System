import { Link } from "react-router-dom";
import StatusBadge from "./StatusBadge";
import DeadlineBadge from "./DeadlineBadge";
import { getExecutableDownloadUrl } from "../api/projects";

const EXECUTABLE_PROJECT_TYPES = ["Desktop Application", "Mobile Application"];
const EXECUTABLE_EXTENSION_BY_TYPE = {
  "Desktop Application": ".dmg",
  "Mobile Application": ".apk",
};

function ProjectCard({
  project,
  onSelectProblemStatement,
  problemStatementLocked,
  onSubmitRepository,
  onSubmitAiChatHistoryLink,
  onSubmitExecutable,
  deadline,
  adminActions,
}) {
  return (
    <div className="flex h-full flex-col rounded border border-surface-border bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 flex-1 text-base font-semibold tracking-tight text-ink">{project.type}</h3>
        <div className="flex shrink-0 items-center gap-2">
          <DeadlineBadge deadline={deadline} />
          <StatusBadge status={project.status} />
        </div>
      </div>

      <div className="mt-3 flex-1">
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
            className="inline-block rounded border border-accent/40 px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:border-accent hover:bg-accent/5 disabled:cursor-not-allowed disabled:border-surface-border disabled:text-ink-muted disabled:hover:bg-transparent"
          >
            Select Problem Statement
          </button>
        ) : (
          <p className="text-sm text-ink-muted">No problem statement selected yet</p>
        )}

        {problemStatementLocked && onSelectProblemStatement && (
          <p className="mt-1 text-xs text-warning">
            Resolve the warning above before selecting a problem statement.
          </p>
        )}

        <div className="mt-2">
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
              {project.repository.canChange && onSubmitRepository && (
                <button
                  onClick={() => onSubmitRepository(project)}
                  className="shrink-0 text-xs font-medium text-accent hover:underline"
                >
                  Change
                </button>
              )}
            </div>
          ) : onSubmitRepository ? (
            <button
              onClick={() => onSubmitRepository(project)}
              className="inline-block rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
            >
              Submit Repository
            </button>
          ) : (
            <p className="text-sm text-ink-muted">No repository submitted yet</p>
          )}
        </div>

        <div className="mt-2">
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
              className="inline-block rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
            >
              Submit AI Chat History Link
            </button>
          ) : (
            <p className="text-sm text-ink-muted">No AI chat history link submitted yet</p>
          )}
        </div>

        {EXECUTABLE_PROJECT_TYPES.includes(project.type) && (
          <div className="mt-2">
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
                className="inline-block rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-ink-muted hover:text-ink"
              >
                Submit Executable ({EXECUTABLE_EXTENSION_BY_TYPE[project.type]})
              </button>
            ) : (
              <p className="text-sm text-ink-muted">No executable submitted yet</p>
            )}
          </div>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-ink-muted">Repository</dt>
            <dd className="mt-0.5 font-medium text-ink">{project.repository ? "Submitted" : "Not submitted"}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Commits</dt>
            <dd className="mt-0.5 font-medium text-ink">{project.commitCount}</dd>
          </div>
        </dl>

        {project.repository && (
          <p className="mt-3 text-xs text-ink-muted">
            {project.lastSyncStatus === "error" ? (
              <span className="text-danger">Unable to synchronize repository.</span>
            ) : project.lastSyncedAt ? (
              `Last synced ${new Date(project.lastSyncedAt).toLocaleString()}`
            ) : (
              "Not yet synchronized — synced automatically by the platform on the configured schedule, no action needed"
            )}
          </p>
        )}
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
