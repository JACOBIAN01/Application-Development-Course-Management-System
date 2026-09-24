import { Link } from "react-router-dom";
import { useStreak } from "../context/StreakContext";

// Hidden at a 0-day streak rather than shown greyed-out - this app avoids
// decorative/always-on icons (see StatCard's "restrained visual language"
// comment), so the flame only appears when there's something to show.
function StreakBadge() {
  const { currentStreak } = useStreak();

  if (!currentStreak) {
    return null;
  }

  return (
    <Link
      to="/activity"
      aria-label={`Current streak: ${currentStreak} day${currentStreak === 1 ? "" : "s"}`}
      className="flex items-center gap-1 rounded border border-surface-border px-3 py-1.5 text-xs font-medium text-warning transition-colors hover:bg-surface-light"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 2c1 2.5-1.5 3.5-1.5 6 0 1 .5 1.8 1.5 1.8s1.5-.8 1.5-1.8c1.5 1 2.5 2.7 2.5 4.5A4 4 0 0 1 6 12.5c0-2.8 1.8-4 2-6.2.1-1.3-.5-2.6 0-4.3Z" />
      </svg>
      {currentStreak}
    </Link>
  );
}

export default StreakBadge;
