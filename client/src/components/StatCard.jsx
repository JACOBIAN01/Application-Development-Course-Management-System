const TONE_BORDER_CLASSES = {
  default: "border-surface-border",
  success: "border-l-4 border-l-success border-surface-border",
  warning: "border-l-4 border-l-warning border-surface-border",
  danger: "border-l-4 border-l-danger border-surface-border",
};

// Small stat tile shared across list pages (user/role/campus counts) and
// the Analytics Dashboard. `tone` adds a colored left border as an
// at-a-glance health signal (e.g. danger for sync errors) - kept subtle,
// no icons or backgrounds, consistent with this app's restrained visual
// language.
function StatCard({ label, value, tone = "default" }) {
  return (
    <div className={`rounded-md border bg-white p-4 ${TONE_BORDER_CLASSES[tone] || TONE_BORDER_CLASSES.default}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-ink">{value}</p>
    </div>
  );
}

export default StatCard;
