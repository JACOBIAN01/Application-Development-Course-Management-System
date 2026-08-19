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

function WeekTrendChart({ weeks }) {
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

function StudentNameList({ students }) {
  if (students.length === 0) {
    return <p className="text-sm text-ink-muted">None.</p>;
  }
  return <p className="text-sm text-ink">{students.map((student) => student.name).join(", ")}</p>;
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
        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Did Not Commit</h4>
        <div className="mt-1">
          <StudentNameList students={week.studentsNotCommitted} />
        </div>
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

  useEffect(() => {
    getWeeklyAnalytics()
      .then(setAnalytics)
      .catch((err) => setError(err.message));
  }, []);

  if (user && user.role !== "admin") {
    return <Navigate to="/" replace />;
  }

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
                  <h2 className="text-sm font-semibold text-ink">Commit Activity Trend</h2>
                  <div className="mt-4">
                    <WeekTrendChart weeks={analytics.weeks} />
                  </div>
                </section>

                <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {analytics.weeks.map((week) => (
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
