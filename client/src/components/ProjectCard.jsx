import { Link } from "react-router-dom";
import StatusBadge from "./StatusBadge";

function ProjectCard({ project, onSelectProblemStatement, onSubmitRepository }) {
  return (
    <div className="flex h-full flex-col rounded border border-surface-border bg-white p-6">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold tracking-tight text-ink">{project.type}</h3>
        <StatusBadge status={project.status} />
      </div>

      <div className="mt-3 flex-1">
        {project.problemStatement ? (
          <p className="text-sm text-ink-muted">{project.problemStatement.title}</p>
        ) : onSelectProblemStatement ? (
          <button
            onClick={() => onSelectProblemStatement(project)}
            className="inline-block rounded border border-accent/40 px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:border-accent hover:bg-accent/5"
          >
            Select Problem Statement
          </button>
        ) : (
          <p className="text-sm text-ink-muted">No problem statement selected yet</p>
        )}

        <div className="mt-2">
          {project.repository ? (
            <a
              href={project.repository.url}
              target="_blank"
              rel="noreferrer"
              className="block truncate text-sm text-accent hover:underline"
            >
              {project.repository.url.replace("https://github.com/", "")}
            </a>
          ) : onSubmitRepository ? (
            <button
              onClick={() => onSubmitRepository(project)}
              className="inline-block text-xs font-medium text-ink-muted transition-colors hover:text-ink"
            >
              Submit Repository
            </button>
          ) : (
            <p className="text-sm text-ink-muted">No repository submitted yet</p>
          )}
        </div>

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
              "Not yet synchronized"
            )}
          </p>
        )}
      </div>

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
