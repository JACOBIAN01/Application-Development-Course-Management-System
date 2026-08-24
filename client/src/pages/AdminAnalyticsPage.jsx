import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { getWeeklyAnalytics } from "../api/analytics";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";

const TREND_STYLES = {
  more: { label: "↑ More", className: "bg-success/10 text-success" },
  fewer: { label: "↓ Fewer", className: "bg-danger/10 text-danger" },
  same: { label: "→ Same", className: "bg-surface-light text-ink-muted" },
  new: { label: "New", className: "bg-accent/10 text-accent" },
  stopped: { label: "Stopped", className: "bg-warning/10 text-warning" },
};

function TrendBadge({ trend }) {
  const style = TREND_STYLES[trend];
  if (!style) {
    return null;
  }
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${style.className}`}>
      {style.label}
    </span>
  );
}

function WeekTrendBarChart({ weeks }) {
  const maxCommits = Math.max(...weeks.map((week) => week.totalCommits), 1);

  return (
    <div className="flex items-end gap-2" style={{ height: "96px" }}>
      {weeks.map((week) => (
        <div key={week.weekNumber} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-xs text-ink-muted">{week.totalCommits}</span>
          <div
            className="w-full rounded-t bg-accent/70"
            style={{ height: `${(week.totalCommits / maxCommits) * 64}px`, minHeight: "2px" }}
            title={`Week ${week.weekNumber}: ${week.totalCommits} commit${week.totalCommits === 1 ? "" : "s"}`}
          />
          <span className="text-xs text-ink-muted">W{week.weekNumber}</span>
        </div>
      ))}
    </div>
  );
}

const LINE_CHART_WIDTH = 600;
const LINE_CHART_HEIGHT = 120;
const LINE_CHART_PADDING = 24;

function WeekTrendLineChart({ weeks }) {
  const maxCommits = Math.max(...weeks.map((week) => week.totalCommits), 1);
  const innerWidth = LINE_CHART_WIDTH - LINE_CHART_PADDING * 2;
  const innerHeight = LINE_CHART_HEIGHT - LINE_CHART_PADDING * 2;
  const stepX = weeks.length > 1 ? innerWidth / (weeks.length - 1) : 0;

  const points = weeks.map((week, index) => ({
    x: LINE_CHART_PADDING + index * stepX,
    y: LINE_CHART_PADDING + innerHeight - (week.totalCommits / maxCommits) * innerHeight,
    week,
  }));

  return (
    <svg
      viewBox={`0 0 ${LINE_CHART_WIDTH} ${LINE_CHART_HEIGHT}`}
      className="w-full text-accent"
      style={{ height: `${LINE_CHART_HEIGHT}px` }}
      role="img"
      aria-label="Commit activity trend line chart"
    >
      <polyline
        points={points.map((p) => `${p.x},${p.y}`).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      {points.map((p) => (
        <g key={p.week.weekNumber}>
          <circle cx={p.x} cy={p.y} r="3" fill="currentColor" />
          <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9" className="fill-ink-muted">
            {p.week.totalCommits}
          </text>
          <text x={p.x} y={LINE_CHART_HEIGHT - 6} textAnchor="middle" fontSize="9" className="fill-ink-muted">
            W{p.week.weekNumber}
          </text>
        </g>
      ))}
    </svg>
  );
}

function StudentNameList({ students }) {
  if (students.length === 0) {
    return <p className="text-sm text-ink-muted">None.</p>;
  }
  return <p className="text-sm text-ink">{students.map((student) => student.name).join(", ")}</p>;
}

// Every roster student for this week, including 0-commit ones, so nobody
// is reduced to a bare name in a list - everyone gets a bar and a number.
function StudentCommitBars({ week }) {
  const combined = [
    ...week.studentsCommitted.map((student) => ({ ...student })),
    ...week.studentsNotCommitted.map((student) => ({ ...student, commitCount: 0 })),
  ].sort((a, b) => b.commitCount - a.commitCount);

  if (combined.length === 0) {
    return <p className="text-sm text-ink-muted">No students on the roster.</p>;
  }

  const maxCount = Math.max(...combined.map((student) => student.commitCount), 1);

  return (
    <ul className="mt-2 space-y-1.5">
      {combined.map((student) => (
        <li key={student.id} className="flex items-center gap-2 text-xs">
          <span className="w-28 shrink-0 truncate text-ink-muted" title={student.name}>
            {student.name}
          </span>
          <div className="h-3 flex-1 rounded bg-surface-subtle">
            <div
              className={`h-full rounded ${student.commitCount === 0 ? "bg-surface-border" : "bg-accent/70"}`}
              style={{
                width: `${(student.commitCount / maxCount) * 100}%`,
                minWidth: student.commitCount === 0 ? "2px" : undefined,
              }}
            />
          </div>
          <span className="w-6 shrink-0 text-right font-medium text-ink">{student.commitCount}</span>
        </li>
      ))}
    </ul>
  );
}

function WeekCard({ week }) {
  return (
    <div className="rounded-md border border-surface-border bg-white p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-ink">Week {week.weekNumber}</h3>
        <span className="text-xs text-ink-muted">
          {new Date(week.startDate).toLocaleDateString()} – {new Date(week.endDate).toLocaleDateString()}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs text-ink-muted sm:grid-cols-2">
        <div>
          <dt className="uppercase tracking-wide">Total Commits</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink">{week.totalCommits}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide">Students Committed</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink">{week.uniqueStudentsCommitted}</dd>
        </div>
      </dl>

      <div className="mt-4">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Commits per Student
        </h4>
        <StudentCommitBars week={week} />
      </div>

      {week.comparedToPreviousWeek.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Week-over-Week Activity
          </h4>
          <ul className="mt-2 space-y-2">
            {week.comparedToPreviousWeek.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink">{entry.name}</span>
                <span className="flex items-center gap-2 text-xs text-ink-muted">
                  {entry.previousWeekCount} → {entry.thisWeekCount}
                  <TrendBadge trend={entry.trend} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AdminAnalyticsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState(null);
  const [chartView, setChartView] = useState("bar");
  const [weekFilter, setWeekFilter] = useState("all");

  useEffect(() => {
    getWeeklyAnalytics()
      .then(setAnalytics)
      .catch((err) => setError(err.message));
  }, []);

  if (user && user.role !== "admin" && user.role !== "teacher") {
    return <Navigate to="/" replace />;
  }

  const visibleWeeks = analytics
    ? weekFilter === "all"
      ? analytics.weeks
      : analytics.weeks.filter((week) => String(week.weekNumber) === weekFilter)
    : [];

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">Aggregated Timeline</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Week-by-week commit activity across every student, to help evaluate learning and engagement.
        </p>

        {error && <p className="mt-6 text-sm text-danger">Unable to load analytics. Please try again.</p>}
        {!error && !analytics && <p className="mt-6 text-sm text-ink-muted">Loading analytics...</p>}

        {analytics && (
          <>
            <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
              <h2 className="text-sm font-semibold text-ink">Students With No Commits Ever</h2>
              <p className="mt-1 text-xs text-ink-muted">
                {analytics.studentsWithNoCommitsEver.length} of {analytics.totalStudents} student
                {analytics.totalStudents === 1 ? "" : "s"}
              </p>
              <div className="mt-2">
                <StudentNameList students={analytics.studentsWithNoCommitsEver} />
              </div>
            </section>

            {analytics.weeks.length === 0 ? (
              <p className="mt-6 text-sm text-ink-muted">
                No commits have been synchronized yet across any student.
              </p>
            ) : (
              <>
                <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-ink">Commit Activity Trend</h2>
                    <div className="flex gap-1 rounded border border-surface-border p-0.5 text-xs">
                      <button
                        onClick={() => setChartView("bar")}
                        className={`rounded px-2 py-1 font-medium transition-colors ${
                          chartView === "bar" ? "bg-primary text-white" : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        Bar
                      </button>
                      <button
                        onClick={() => setChartView("line")}
                        className={`rounded px-2 py-1 font-medium transition-colors ${
                          chartView === "line" ? "bg-primary text-white" : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        Line
                      </button>
                    </div>
                  </div>
                  <div className="mt-4">
                    {chartView === "bar" ? (
                      <WeekTrendBarChart weeks={analytics.weeks} />
                    ) : (
                      <WeekTrendLineChart weeks={analytics.weeks} />
                    )}
                  </div>
                </section>

                <div className="mt-6 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-ink">Weekly Detail</h2>
                  <div>
                    <label htmlFor="weekFilter" className="sr-only">
                      Filter by week
                    </label>
                    <select
                      id="weekFilter"
                      value={weekFilter}
                      onChange={(event) => setWeekFilter(event.target.value)}
                      className="rounded border border-surface-border px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      <option value="all">All Weeks</option>
                      {analytics.weeks.map((week) => (
                        <option key={week.weekNumber} value={String(week.weekNumber)}>
                          Week {week.weekNumber}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {visibleWeeks.map((week) => (
                    <WeekCard key={week.weekNumber} week={week} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default AdminAnalyticsPage;
