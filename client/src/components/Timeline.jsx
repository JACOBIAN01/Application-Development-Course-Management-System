import { useState } from "react";

function formatDate(value) {
  return new Date(value).toLocaleDateString();
}

function Timeline({ weeks, onSelectCommit }) {
  const [weekFilter, setWeekFilter] = useState("all");

  if (weeks.length === 0) {
    return <p className="mt-2 text-sm text-ink-muted">No commits have been synchronized yet.</p>;
  }

  const visibleWeeks =
    weekFilter === "all" ? weeks : weeks.filter((week) => String(week.weekNumber) === weekFilter);

  return (
    <div>
      <div className="flex items-center justify-end">
        <label htmlFor="timelineWeekFilter" className="sr-only">
          Filter by week
        </label>
        <select
          id="timelineWeekFilter"
          value={weekFilter}
          onChange={(event) => setWeekFilter(event.target.value)}
          className="rounded border border-surface-border px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
        >
          <option value="all">All Weeks</option>
          {weeks.map((week) => (
            <option key={week.weekNumber} value={String(week.weekNumber)}>
              Week {week.weekNumber}
            </option>
          ))}
        </select>
      </div>

      <ol className="mt-3 max-h-[420px] space-y-6 overflow-y-auto pr-1">
        {visibleWeeks.map((week) => (
          <li key={week.weekNumber}>
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-ink">Week {week.weekNumber}</h3>
              <span className="text-xs text-ink-muted">
                {formatDate(week.startDate)} – {formatDate(week.endDate)}
              </span>
            </div>
            <ul className="mt-2 space-y-3 border-l-2 border-surface-border pl-4">
              {week.commits.map((commit) => (
                <li key={commit.sha}>
                  <button
                    onClick={() => onSelectCommit(commit.sha)}
                    className="text-left text-sm font-medium text-ink hover:text-accent"
                  >
                    {commit.message.split("\n")[0]}
                  </button>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {commit.author} · {formatDate(commit.committedAt)} · +{commit.additions} -
                    {commit.deletions}
                  </p>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default Timeline;
