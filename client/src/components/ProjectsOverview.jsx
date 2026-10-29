import StatusBadge from "./StatusBadge";
import DeadlineBadge from "./DeadlineBadge";
import EmptyState from "./EmptyState";

function ProjectsOverview({ projects, deadlines, onSelectProject, userName }) {
  const firstName = userName?.split(" ")[0];

  return (
    <div className="rounded-lg border border-surface-border bg-white p-6 shadow-card">
      <h3 className="text-base font-semibold tracking-tight text-ink">
        Welcome back{firstName ? `, ${firstName}` : ""}.
      </h3>
      <p className="mt-1 text-sm text-ink-muted">
        Select a project from the list to view full details, or choose one below.
      </p>

      {projects.length === 0 ? (
        <div className="mt-4">
          <EmptyState message="No projects have been set up yet." />
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {projects.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => onSelectProject(project.id)}
              className="flex flex-col items-start gap-2 rounded-lg border border-surface-border bg-white p-4 text-left transition-all duration-150 ease-apple hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
            >
              <div className="flex w-full flex-wrap items-start justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{project.type}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <DeadlineBadge deadline={deadlines[project.type]} submitted={Boolean(project.repository)} />
                  <StatusBadge status={project.status} />
                </div>
              </div>

              <p className="text-xs text-ink-muted">
                {project.problemStatement ? project.problemStatement.title : "No problem statement selected yet"}
              </p>

              <p className="text-xs text-ink-muted">
                {project.repository ? "Repository: Submitted" : "Repository: Not submitted"} · {project.commitCount}{" "}
                commits
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default ProjectsOverview;
