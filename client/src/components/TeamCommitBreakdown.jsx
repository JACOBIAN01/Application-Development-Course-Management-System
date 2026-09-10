import { useEffect, useState } from "react";
import { getTeamCommitBreakdown } from "../api/teams";

// Per-member commit totals for a team's shared repository, compact bar
// comparison in the same visual language as the Analytics dashboard's
// StudentCommitBars - simplified here since a team only ever has 3
// members, so no roster-diffing/search is needed.
function TeamCommitBreakdown({ teamId }) {
  const [breakdown, setBreakdown] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getTeamCommitBreakdown(teamId)
      .then((data) => setBreakdown(data.breakdown))
      .catch((err) => setError(err.message));
  }, [teamId]);

  if (error) {
    return <p className="text-sm text-danger">Unable to load commit breakdown. Please try again.</p>;
  }
  if (!breakdown) {
    return <p className="text-sm text-ink-muted">Loading commit breakdown...</p>;
  }

  const maxCount = Math.max(...breakdown.map((member) => member.commitCount), 1);

  return (
    <ul className="space-y-2">
      {breakdown.map((member) => (
        <li key={member.studentId} className="flex items-center gap-3 text-sm">
          <span className="w-32 shrink-0 truncate text-ink" title={member.name}>
            {member.name}
          </span>
          <div className="h-3 flex-1 rounded bg-surface-subtle">
            <div
              className={`h-full rounded ${member.commitCount === 0 ? "bg-surface-border" : "bg-accent/70"}`}
              style={{
                width: `${(member.commitCount / maxCount) * 100}%`,
                minWidth: member.commitCount === 0 ? "2px" : undefined,
              }}
            />
          </div>
          <span className="w-16 shrink-0 text-right text-xs text-ink-muted">
            {member.commitCount} commit{member.commitCount === 1 ? "" : "s"}
          </span>
          <span className="w-24 shrink-0 text-right text-xs text-ink-muted">
            +{member.additions}/-{member.deletions}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default TeamCommitBreakdown;
