import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMyActivity } from "../api/analytics";
import AppHeader from "../components/AppHeader";
import StatCard from "../components/StatCard";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";

function formatWeekRange(startDate, endDate) {
  const options = { month: "short", day: "numeric" };
  return `${new Date(startDate).toLocaleDateString(undefined, options)} – ${new Date(endDate).toLocaleDateString(
    undefined,
    options
  )}`;
}

function ActivityPage() {
  const navigate = useNavigate();
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getMyActivity()
      .then(setActivity)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="min-h-screen bg-surface-subtle">
      <AppHeader
        back={
          <button onClick={() => navigate(-1)} className="text-sm font-medium text-accent hover:underline">
            ← Back
          </button>
        }
      />

      <main className="mx-auto max-w-2xl px-6 py-8">
        <h1 className="text-lg font-semibold text-ink">My Coding Activity</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Your commit activity across all projects, by week.
        </p>

        {error && (
          <div className="mt-6">
            <EmptyState message="Unable to load your activity. Please try again." tone="danger" />
          </div>
        )}

        {!error && !activity && (
          <div className="mt-6">
            <LoadingState message="Loading activity..." />
          </div>
        )}

        {activity && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-4">
              <StatCard label="Current Streak" value={`${activity.currentStreak} day${activity.currentStreak === 1 ? "" : "s"}`} />
              <StatCard label="Longest Streak" value={`${activity.longestStreak} day${activity.longestStreak === 1 ? "" : "s"}`} />
            </div>

            <section className="mt-6 rounded-md border border-surface-border bg-white p-5">
              {activity.weeks.length === 0 ? (
                <EmptyState message="No commits synchronized yet. Your activity will appear here once your repository has been synced." />
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-surface-border text-xs uppercase tracking-wide text-ink-muted">
                    <tr>
                      <th className="py-2 font-medium">Week</th>
                      <th className="py-2 text-right font-medium">Commits</th>
                      <th className="py-2 text-right font-medium">Lines Changed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...activity.weeks].reverse().map((week) => (
                      <tr key={week.weekNumber} className="border-b border-surface-border last:border-0">
                        <td className="py-3 text-ink">{formatWeekRange(week.startDate, week.endDate)}</td>
                        <td className="py-3 text-right font-medium text-ink">{week.commitCount}</td>
                        <td className="py-3 text-right text-ink-muted">
                          <span className="text-success">+{week.additions}</span>{" "}
                          <span className="text-danger">-{week.deletions}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default ActivityPage;
