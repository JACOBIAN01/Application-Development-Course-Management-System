function formatDate(value) {
  return new Date(value).toLocaleDateString();
}

function Timeline({ weeks }) {
  if (weeks.length === 0) {
    return <p className="mt-2 text-sm text-ink-muted">No commits have been synchronized yet.</p>;
  }

  return (
    <ol className="mt-4 space-y-6">
      {weeks.map((week) => (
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
                <a
                  href={commit.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-ink hover:text-accent"
                >
                  {commit.message.split("\n")[0]}
                </a>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {commit.author} · {formatDate(commit.committedAt)} · +{commit.additions} -{commit.deletions}
                </p>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

export default Timeline;
