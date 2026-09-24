import { Link } from "react-router-dom";
import { useStreak } from "../context/StreakContext";

// Hidden while the streak hasn't loaded yet (or for non-students), but once
// loaded it's always shown, LeetCode-style - grey at 0, amber once there's
// an active streak - so the badge stays a reliable, always-present link to
// /activity rather than appearing/disappearing as the streak changes.
function StreakBadge() {
  const { currentStreak } = useStreak();

  if (currentStreak === null) {
    return null;
  }

  const isActive = currentStreak > 0;

  return (
    <Link
      to="/activity"
      aria-label={`Current streak: ${currentStreak} day${currentStreak === 1 ? "" : "s"}`}
      className={`flex items-center gap-1 rounded border border-surface-border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-light ${
        isActive ? "text-warning" : "text-ink-muted"
      }`}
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
