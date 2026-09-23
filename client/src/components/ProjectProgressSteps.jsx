import { PROJECT_STATUS_ORDER } from "./StatusBadge";

// Compact horizontal stepper giving "how far along" context that the
// StatusBadge pill alone doesn't convey - purely derived from the
// project's own status, no new data required.
function ProjectProgressSteps({ status }) {
  const currentIndex = PROJECT_STATUS_ORDER.indexOf(status);

  return (
    <ol className="mt-3 flex items-center gap-1" aria-label="Project progress">
      {PROJECT_STATUS_ORDER.map((step, index) => {
        const isComplete = index < currentIndex;
        const isCurrent = index === currentIndex;
        return (
          <li key={step} className="flex flex-1 items-center gap-1" title={step}>
            <span
              className={`h-1.5 flex-1 rounded-full ${
                isCurrent ? "bg-accent" : isComplete ? "bg-accent/60" : "bg-surface-border"
              }`}
            />
          </li>
        );
      })}
    </ol>
  );
}

export default ProjectProgressSteps;
