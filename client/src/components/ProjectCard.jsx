import { Link } from "react-router-dom";
import StatusBadge from "./StatusBadge";

function ProjectCard({ project, onSelectProblemStatement, onSubmitRepository }) {
  return (
    <div className="rounded-md border border-surface-border bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">{project.type}</h3>
        <StatusBadge status={project.status} />
      </div>

      {project.problemStatement ? (
        <p className="mt-2 text-sm text-ink-muted">{project.problemStatement.title}</p>
      ) : onSelectProblemStatement ? (
        <button
          onClick={() => onSelectProblemStatement(project)}
          className="mt-2 block text-sm font-medium text-accent hover:underline"
        >
          Select Problem Statement
        </button>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">No problem statement selected yet</p>
      )}

      {project.repository ? (
        <a
          href={project.repository.url}
          target="_blank"
          rel="noreferrer"
          className="mt-1 block truncate text-sm text-accent hover:underline"
        >
          {project.repository.url.replace("https://github.com/", "")}
        </a>
      ) : onSubmitRepository ? (
        <button
          onClick={() => onSubmitRepository(project)}
          className="mt-1 block text-sm font-medium text-accent hover:underline"
        >
          Submit Repository
        </button>
      ) : (
        <p className="mt-1 text-sm text-ink-muted">No repository submitted yet</p>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs text-ink-muted">
        <div>
          <dt className="uppercase tracking-wide">Repository</dt>
          <dd className="mt-0.5 text-ink">{project.repository ? "Submitted" : "Not submitted"}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide">Commits</dt>
          <dd className="mt-0.5 text-ink">{project.commitCount}</dd>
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

      <Link
        to={`/projects/${project.id}`}
        className="mt-3 block text-sm font-medium text-accent hover:underline"
      >
        View Details →
      </Link>
    </div>
  );
}

export default ProjectCard;
