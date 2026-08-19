const STATUS_STYLES = {
  "Not Started": "bg-surface-light text-ink-muted border-surface-border",
  "Problem Selected": "bg-accent/10 text-accent border-accent/20",
  "Repository Submitted": "bg-primary/10 text-primary border-primary/20",
  "In Progress": "bg-warning/10 text-warning border-warning/20",
  Completed: "bg-success/10 text-success border-success/20",
};

function StatusBadge({ status }) {
  const styles = STATUS_STYLES[status] || STATUS_STYLES["Not Started"];

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${styles}`}
    >
      {status}
    </span>
  );
}

export default StatusBadge;
