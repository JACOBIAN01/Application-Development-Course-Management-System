import StatusBadge from "./StatusBadge";
import DeadlineBadge from "./DeadlineBadge";

// Mirrors DeadlineBadge's own day-count logic so a row only shows the
// deadline badge for exactly the cases DeadlineBadge itself renders as
// "urgent"/"overdue" (red-filled), not its more common "normal" tone.
function isUrgentDeadline(deadline) {
  if (!deadline) return false;
  const diffMs = new Date(deadline).getTime() - Date.now();
  if (diffMs <= 0) return true;
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return days <= 1;
}

function NavRow({ label, isActive, onClick, children }) {
  return (
    <li className="shrink-0 lg:shrink">
      <button
        type="button"
        onClick={onClick}
        aria-current={isActive ? "page" : undefined}
        className={`flex w-full flex-col items-start gap-1.5 rounded-md border-l-2 px-3 py-2.5 text-left transition-colors duration-150 ease-apple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 ${
          isActive ? "border-l-accent bg-accent/5" : "border-l-transparent hover:bg-surface-light"
        }`}
      >
        <span className={`text-sm whitespace-nowrap ${isActive ? "font-semibold text-primary" : "font-medium text-ink"}`}>
          {label}
        </span>
        {children}
      </button>
    </li>
  );
}

function ProjectNavSidebar({ projects, deadlines, selectedProjectId, onSelect }) {
  return (
    <nav aria-label="Projects" className="lg:w-60 lg:shrink-0">
      <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
        <NavRow label="Overview" isActive={!selectedProjectId} onClick={() => onSelect(null)} />

        {projects.map((project) => {
          const deadline = deadlines[project.type];
          return (
            <NavRow
              key={project.id}
              label={project.type}
              isActive={project.id === selectedProjectId}
              onClick={() => onSelect(project.id)}
            >
              <span className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={project.status} />
                {isUrgentDeadline(deadline) && <DeadlineBadge deadline={deadline} />}
              </span>
            </NavRow>
          );
        })}
      </ul>
    </nav>
  );
}

export default ProjectNavSidebar;
