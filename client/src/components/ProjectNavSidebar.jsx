import { useState } from "react";
import StatusBadge from "./StatusBadge";
import DeadlineBadge from "./DeadlineBadge";

function ChevronIcon({ className }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
      <path d="M12.5 5l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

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

// `viva` is only passed for students on the viva list: { isActive, booked, onSelect }.
function ProjectNavSidebar({ projects, deadlines, selectedProjectId, onSelect, viva }) {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <nav aria-label="Projects" className="lg:shrink-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold uppercase tracking-wide text-ink-muted ${isOpen ? "" : "lg:hidden"}`}>
          Projects
        </span>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"}
          className="shrink-0 rounded-md border border-surface-border p-1 text-ink-muted transition-colors duration-150 ease-apple hover:bg-surface-light hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
        >
          <ChevronIcon className={`h-3.5 w-3.5 transition-transform duration-300 ease-apple ${isOpen ? "" : "rotate-180"}`} />
        </button>
      </div>

      <div
        className={`overflow-hidden transition-all duration-300 ease-apple ${
          isOpen ? "max-h-[999px] opacity-100 lg:w-64" : "max-h-0 opacity-0 lg:max-h-none lg:w-0"
        }`}
      >
        <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
          <NavRow label="Overview" isActive={!selectedProjectId && !viva?.isActive} onClick={() => onSelect(null)} />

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
                  {isUrgentDeadline(deadline) && <DeadlineBadge deadline={deadline} submitted={Boolean(project.repository)} />}
                </span>
              </NavRow>
            );
          })}

          {viva && (
            <NavRow label="Your Viva" isActive={viva.isActive} onClick={viva.onSelect}>
              <span className="text-xs text-ink-muted">{viva.booked ? "Booked" : "Book your slot"}</span>
            </NavRow>
          )}
        </ul>
      </div>
    </nav>
  );
}

export default ProjectNavSidebar;
