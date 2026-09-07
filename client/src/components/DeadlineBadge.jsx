// Every state stays in the red family so a configured deadline always
// reads as "deadline" at a glance next to StatusBadge, rather than
// blending into neutral badges - a light red tint while time remains,
// escalating to a solid crimson fill once it's due today/overdue.
const TONE_STYLES = {
  overdue: "bg-danger text-white border-danger",
  urgent: "bg-danger text-white border-danger",
  normal: "bg-danger/10 text-danger border-danger/30",
};

function formatCountdown(deadline) {
  const diffMs = new Date(deadline).getTime() - Date.now();

  if (diffMs <= 0) {
    return { label: "Overdue", tone: "overdue" };
  }

  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  if (days === 0) {
    return { label: `Due today · ${hours}h left`, tone: "urgent" };
  }
  return { label: `${days}d ${hours}h left`, tone: days <= 1 ? "urgent" : "normal" };
}

// Static - computed fresh on each render/page load, no live ticking.
// Renders nothing when no deadline is set, matching CampusBadge's
// "absence is informative enough" convention.
function DeadlineBadge({ deadline }) {
  if (!deadline) {
    return null;
  }

  const { label, tone } = formatCountdown(deadline);

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${TONE_STYLES[tone]}`}
    >
      {label}
    </span>
  );
}

export default DeadlineBadge;
