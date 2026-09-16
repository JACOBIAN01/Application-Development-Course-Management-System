import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { getWeeklyAnalytics, getProjectHealth, getTeamAnalytics } from "../api/analytics";
import { getMajorProjectPendingGroups } from "../api/settings";
import { getTeam } from "../api/teams";
import { useAuth } from "../context/AuthContext";
import AppHeader from "../components/AppHeader";
import StatCard from "../components/StatCard";
import CampusBadge from "../components/CampusBadge";
import TeamCommitBreakdown from "../components/TeamCommitBreakdown";
import { PROJECT_STATUS_ORDER } from "../components/StatusBadge";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "commits", label: "Commit Activity" },
  { id: "projects", label: "Project Health" },
  { id: "students", label: "Students" },
  { id: "teams", label: "Team Projects" },
];

const STATUS_BAR_COLORS = {
  "Not Started": "bg-surface-border",
  "Problem Selected": "bg-accent",
  "Repository Submitted": "bg-primary",
  "In Progress": "bg-warning",
  Completed: "bg-success",
};

const EMPTY_PROJECT_BUCKET = {
  totalProjects: 0,
  statusCounts: Object.fromEntries(PROJECT_STATUS_ORDER.map((status) => [status, 0])),
  repositorySubmittedCount: 0,
  aiChatHistoryLinkSubmittedCount: 0,
  syncErrorCount: 0,
  problemStatementsClaimed: 0,
};

function pct(count, total) {
  if (!total) {
    return "—";
  }
  return `${Math.round((count / total) * 100)}%`;
}

// Recomputes a week's totals from its per-student breakdown, scoped to one
// campus - "all" returns the week unchanged. Every stat on WeekCard is
// derived this way so the campus filter never needs a server round trip.
function deriveWeekForCampus(week, campus) {
  if (campus === "all") {
    return week;
  }
  const studentsCommitted = week.studentsCommitted.filter((student) => student.campus === campus);
  const studentsNotCommitted = week.studentsNotCommitted.filter((student) => student.campus === campus);
  const comparedToPreviousWeek = week.comparedToPreviousWeek.filter((student) => student.campus === campus);
  return {
    ...week,
    studentsCommitted,
    studentsNotCommitted,
    comparedToPreviousWeek,
    totalCommits: studentsCommitted.reduce((sum, student) => sum + student.commitCount, 0),
    uniqueStudentsCommitted: studentsCommitted.length,
    totalAdditions: studentsCommitted.reduce((sum, student) => sum + student.additions, 0),
    totalDeletions: studentsCommitted.reduce((sum, student) => sum + student.deletions, 0),
    totalFilesChanged: studentsCommitted.reduce((sum, student) => sum + student.filesChanged, 0),
  };
}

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

// Every roster student for this week, including 0-commit ones, so nobody
// is reduced to a bare name in a list - everyone gets a bar and a number.
function StudentCommitBars({ week, searchQuery }) {
  const combined = [
    ...week.studentsCommitted.map((student) => ({ ...student })),
    ...week.studentsNotCommitted.map((student) => ({ ...student, commitCount: 0 })),
  ].sort((a, b) => b.commitCount - a.commitCount);

  if (combined.length === 0) {
    return <p className="text-sm text-ink-muted">No students on the roster.</p>;
  }

  const query = searchQuery.trim().toLowerCase();
  const visible = query ? combined.filter((student) => student.name.toLowerCase().includes(query)) : combined;

  if (visible.length === 0) {
    return <p className="mt-2 text-sm text-ink-muted">No students match your search.</p>;
  }

  const maxCount = Math.max(...combined.map((student) => student.commitCount), 1);

  return (
    <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto pr-1">
      {visible.map((student) => (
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
  const [studentSearch, setStudentSearch] = useState("");
  const topContributor = [...week.studentsCommitted].sort((a, b) => b.commitCount - a.commitCount)[0];

  return (
    <div className="rounded-md border border-surface-border bg-white p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-ink">Week {week.weekNumber}</h3>
        <span className="text-xs text-ink-muted">
          {new Date(week.startDate).toLocaleDateString()} – {new Date(week.endDate).toLocaleDateString()}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs text-ink-muted sm:grid-cols-4">
        <div>
          <dt className="uppercase tracking-wide">Total Commits</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink">{week.totalCommits}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide">Students Committed</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink">{week.uniqueStudentsCommitted}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide">Lines Changed</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink">
            +{week.totalAdditions} / -{week.totalDeletions}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide">Files Changed</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink">{week.totalFilesChanged}</dd>
        </div>
      </dl>

      {topContributor && (
        <div className="mt-4 rounded border border-accent/20 bg-accent/5 px-3 py-2 text-sm">
          <span className="text-ink-muted">Top Contributor: </span>
          <span className="font-medium text-ink">{topContributor.name}</span>{" "}
          <span className="text-ink-muted">
            ({topContributor.commitCount} commit{topContributor.commitCount === 1 ? "" : "s"})
          </span>
        </div>
      )}

      {week.comparedToPreviousWeek.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Week-over-Week Activity
          </h4>
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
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

      <div className="mt-4">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Commits per Student
        </h4>
        <label htmlFor={`week-${week.weekNumber}-student-search`} className="sr-only">
          Search students
        </label>
        <input
          id={`week-${week.weekNumber}-student-search`}
          type="text"
          value={studentSearch}
          onChange={(event) => setStudentSearch(event.target.value)}
          placeholder="Search students"
          className="mt-2 w-full rounded-md border border-surface-border px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <StudentCommitBars week={week} searchQuery={studentSearch} />
      </div>
    </div>
  );
}

function StatusDistributionBar({ statusCounts, total }) {
  if (!total) {
    return <p className="mt-3 text-sm text-ink-muted">No projects yet.</p>;
  }

  return (
    <>
      <div className="mt-3 flex h-4 overflow-hidden rounded bg-surface-subtle">
        {PROJECT_STATUS_ORDER.map((status) => {
          const count = statusCounts[status] || 0;
          if (count === 0) {
            return null;
          }
          return (
            <div
              key={status}
              className={STATUS_BAR_COLORS[status]}
              style={{ width: `${(count / total) * 100}%` }}
              title={`${status}: ${count}`}
            />
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        {PROJECT_STATUS_ORDER.map((status) => (
          <li key={status} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${STATUS_BAR_COLORS[status]}`} />
            {status}: <span className="font-medium text-ink">{statusCounts[status] || 0}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function OverviewTab({ analytics, projectHealth, campus }) {
  const scopedRoster =
    campus === "all" ? analytics.roster : analytics.roster.filter((student) => student.campus === campus);
  const scopedNeverCommitted =
    campus === "all"
      ? analytics.studentsWithNoCommitsEver
      : analytics.studentsWithNoCommitsEver.filter((student) => student.campus === campus);
  const latestWeek =
    analytics.weeks.length > 0 ? deriveWeekForCampus(analytics.weeks[analytics.weeks.length - 1], campus) : null;
  const bucket = campus === "all" ? projectHealth.overall : projectHealth.byCampus[campus] || EMPTY_PROJECT_BUCKET;

  const totalStudents = scopedRoster.length;
  const neverCommittedShare = totalStudents ? scopedNeverCommitted.length / totalStudents : 0;

  return (
    <div className="mt-6 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total Students" value={totalStudents} />
        <StatCard label="Engaged This Week" value={latestWeek ? latestWeek.uniqueStudentsCommitted : 0} />
        <StatCard
          label="Never Committed"
          value={`${scopedNeverCommitted.length} (${pct(scopedNeverCommitted.length, totalStudents)})`}
          tone={neverCommittedShare > 0.3 ? "warning" : "default"}
        />
        <StatCard
          label="Projects Completed"
          value={pct(bucket.statusCounts.Completed, bucket.totalProjects)}
          tone="success"
        />
        <StatCard
          label="Repository Submitted"
          value={pct(bucket.repositorySubmittedCount, bucket.totalProjects)}
        />
        <StatCard
          label="AI Chat History Submitted"
          value={pct(bucket.aiChatHistoryLinkSubmittedCount, bucket.totalProjects)}
        />
        <StatCard
          label="Sync Health"
          value={bucket.syncErrorCount > 0 ? `${bucket.syncErrorCount} failing` : "All syncing"}
          tone={bucket.syncErrorCount > 0 ? "danger" : "success"}
        />
        <StatCard label="Problem Statements Claimed" value={bucket.problemStatementsClaimed} />
      </div>

      <div className="rounded-md border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Project Status Distribution</h2>
        <StatusDistributionBar statusCounts={bucket.statusCounts} total={bucket.totalProjects} />
      </div>
    </div>
  );
}

function CommitActivityTab({ analytics, campus }) {
  const [chartView, setChartView] = useState("bar");
  const [weekFilter, setWeekFilter] = useState(() =>
    analytics.weeks.length > 0 ? String(analytics.weeks[analytics.weeks.length - 1].weekNumber) : ""
  );

  if (analytics.weeks.length === 0) {
    return (
      <p className="mt-6 text-sm text-ink-muted">No commits have been synchronized yet across any student.</p>
    );
  }

  const scopedWeeks = analytics.weeks.map((week) => deriveWeekForCampus(week, campus));
  const selectedWeek =
    scopedWeeks.find((week) => String(week.weekNumber) === weekFilter) || scopedWeeks[scopedWeeks.length - 1];

  return (
    <div className="mt-6">
      <section className="rounded-md border border-surface-border bg-white p-5">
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
            <WeekTrendBarChart weeks={scopedWeeks} />
          ) : (
            <WeekTrendLineChart weeks={scopedWeeks} />
          )}
        </div>
      </section>

      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Weekly Detail</h2>
        <div>
          <label htmlFor="weekFilter" className="sr-only">
            Select week
          </label>
          <select
            id="weekFilter"
            value={weekFilter}
            onChange={(event) => setWeekFilter(event.target.value)}
            className="rounded border border-surface-border px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
          >
            {analytics.weeks.map((week) => (
              <option key={week.weekNumber} value={String(week.weekNumber)}>
                Week {week.weekNumber}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3">
        <WeekCard key={selectedWeek.weekNumber} week={selectedWeek} />
      </div>
    </div>
  );
}

function ProjectHealthTab({ projectHealth, campus }) {
  const bucket = campus === "all" ? projectHealth.overall : projectHealth.byCampus[campus] || EMPTY_PROJECT_BUCKET;
  const scopedSyncErrors =
    campus === "all" ? projectHealth.syncErrors : projectHealth.syncErrors.filter((entry) => entry.campus === campus);

  return (
    <div className="mt-6 space-y-6">
      <section className="rounded-md border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Project Status Breakdown</h2>
        <StatusDistributionBar statusCounts={bucket.statusCounts} total={bucket.totalProjects} />
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total Projects" value={bucket.totalProjects} />
        <StatCard
          label="Repository Submitted"
          value={`${bucket.repositorySubmittedCount} (${pct(bucket.repositorySubmittedCount, bucket.totalProjects)})`}
        />
        <StatCard
          label="AI Chat History Submitted"
          value={`${bucket.aiChatHistoryLinkSubmittedCount} (${pct(
            bucket.aiChatHistoryLinkSubmittedCount,
            bucket.totalProjects
          )})`}
        />
        <StatCard label="Problem Statements Claimed" value={bucket.problemStatementsClaimed} />
      </div>

      <StatCard
        label="Problem Statement Bank (all campuses)"
        value={projectHealth.problemStatementBankSize ?? "Unavailable"}
      />

      <section className="rounded-md border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Sync Errors</h2>
        {scopedSyncErrors.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">No projects are currently failing to sync.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {scopedSyncErrors.map((entry) => (
              <li
                key={entry.projectId}
                className="flex items-center justify-between gap-3 rounded border border-danger/20 bg-danger/5 px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">
                    {entry.studentName} — {entry.projectType}
                  </p>
                  <p className="truncate text-xs text-danger">{entry.lastSyncError || "Unknown error"}</p>
                </div>
                {entry.studentId && (
                  <Link
                    to={`/students/${entry.studentId}/projects`}
                    className="shrink-0 text-xs font-medium text-accent hover:underline"
                  >
                    View →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const ENGAGEMENT_STYLES = {
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
};

const ENGAGEMENT_FILTERS = [
  { value: "all", label: "All" },
  { value: "Committed this week", label: "Committed this week" },
  { value: "Inactive this week", label: "Inactive this week" },
  { value: "Never committed", label: "Never committed" },
];

function StudentsTab({ analytics, campus }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [engagementFilter, setEngagementFilter] = useState("all");

  const scopedRoster =
    campus === "all" ? analytics.roster : analytics.roster.filter((student) => student.campus === campus);
  const neverCommittedIds = new Set(analytics.studentsWithNoCommitsEver.map((student) => student.id));
  const latestWeek = analytics.weeks.length > 0 ? analytics.weeks[analytics.weeks.length - 1] : null;
  const committedThisWeekIds = new Set(
    latestWeek ? latestWeek.studentsCommitted.map((student) => student.id) : []
  );

  function engagementFor(studentId) {
    if (committedThisWeekIds.has(studentId)) {
      return { label: "Committed this week", tone: "success" };
    }
    if (neverCommittedIds.has(studentId)) {
      return { label: "Never committed", tone: "danger" };
    }
    return { label: "Inactive this week", tone: "warning" };
  }

  const query = searchQuery.trim().toLowerCase();
  const filteredRoster = scopedRoster.filter((student) => {
    const matchesQuery = !query || student.name.toLowerCase().includes(query);
    const matchesEngagement =
      engagementFilter === "all" || engagementFor(student.id).label === engagementFilter;
    return matchesQuery && matchesEngagement;
  });

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="student-engagement-search" className="sr-only">
          Search students
        </label>
        <input
          id="student-engagement-search"
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search by name"
          className="w-full max-w-sm rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        />
        <label htmlFor="student-engagement-filter" className="sr-only">
          Filter by engagement
        </label>
        <select
          id="student-engagement-filter"
          value={engagementFilter}
          onChange={(event) => setEngagementFilter(event.target.value)}
          className="rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        >
          {ENGAGEMENT_FILTERS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {filteredRoster.length === 0 ? (
        <p className="mt-4 text-sm text-ink-muted">No students match your search or filter.</p>
      ) : (
        <div className="mt-4 max-h-[32rem] overflow-auto rounded-md border border-surface-border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Engagement</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filteredRoster.map((student) => {
                const engagement = engagementFor(student.id);
                return (
                  <tr key={student.id} className="border-b border-surface-border last:border-0">
                    <td className="px-4 py-3 text-ink">
                      <div className="flex items-center gap-2">
                        {student.name}
                        <CampusBadge campus={student.campus} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                          ENGAGEMENT_STYLES[engagement.tone]
                        }`}
                      >
                        {engagement.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Link
                        to={`/students/${student.id}/projects`}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        View Projects →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const EMPTY_TEAM_BUCKET = {
  teamsFormed: 0,
  teamsWithRepository: 0,
  statusCounts: Object.fromEntries(PROJECT_STATUS_ORDER.map((status) => [status, 0])),
  totalCommits: 0,
  totalAdditions: 0,
  totalDeletions: 0,
};

// Recomputes a team-growth week's totals from its per-team breakdown,
// scoped to one campus - mirrors deriveWeekForCampus above but for teams.
function deriveTeamWeekForCampus(week, campus) {
  if (campus === "all") {
    return week;
  }
  const teamsCommitted = week.teamsCommitted.filter((team) => team.campus === campus);
  return {
    ...week,
    teamsCommitted,
    totalCommits: teamsCommitted.reduce((sum, team) => sum + team.commitCount, 0),
    totalAdditions: teamsCommitted.reduce((sum, team) => sum + team.additions, 0),
    totalDeletions: teamsCommitted.reduce((sum, team) => sum + team.deletions, 0),
  };
}

// Lazy-loaded only for the selected team - reuses the exact same
// GET /api/teams/:teamId + commit-breakdown data a student sees for their
// own team, already accessible to admin/teacher for any team.
function TeamDrillDown({ teamId }) {
  const [team, setTeam] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setTeam(null);
    setError(null);
    getTeam(teamId)
      .then((data) => setTeam(data.team))
      .catch((err) => setError(err.message));
  }, [teamId]);

  if (error) {
    return <p className="mt-3 text-sm text-danger">Unable to load this team. Please try again.</p>;
  }
  if (!team) {
    return <p className="mt-3 text-sm text-ink-muted">Loading team...</p>;
  }

  return (
    <div className="mt-3 rounded-md border border-surface-border bg-white p-5">
      <h3 className="text-sm font-semibold text-ink">{team.groupName || "Team"} — Who's Contributing</h3>
      <p className="mt-1 text-xs text-ink-muted">
        Commits made by each teammate to the team's shared project repository.
      </p>
      <div className="mt-3">
        <TeamCommitBreakdown teamId={teamId} />
      </div>
    </div>
  );
}

function TeamsTable({ teams, selectedTeamId, onSelect }) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visible = query ? teams.filter((team) => team.groupName?.toLowerCase().includes(query)) : teams;

  if (teams.length === 0) {
    return <p className="mt-3 text-sm text-ink-muted">No teams formed yet.</p>;
  }

  return (
    <div>
      <label htmlFor="teamSearch" className="sr-only">
        Search by group name
      </label>
      <input
        id="teamSearch"
        type="text"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search by group name"
        className="mt-3 w-full max-w-sm rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
      />
      {visible.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">No teams match your search.</p>
      ) : (
        <div className="mt-3 max-h-96 overflow-auto rounded-md border border-surface-border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Group</th>
                <th className="px-4 py-3 font-medium">Campus</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Members</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {visible.map((team) => (
                <tr
                  key={team.id}
                  className={`border-b border-surface-border last:border-0 ${
                    selectedTeamId === team.id ? "bg-accent/5" : ""
                  }`}
                >
                  <td className="px-4 py-3 text-ink">{team.groupName || "(unnamed)"}</td>
                  <td className="px-4 py-3">
                    <CampusBadge campus={team.campus} />
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{team.status}</td>
                  <td className="px-4 py-3 text-ink-muted">{team.memberCount}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      onClick={() => onSelect(team.id)}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      {selectedTeamId === team.id ? "Selected" : "View Contributions →"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Team-only counterpart to the other tabs above - reuses the same
// StatCard/StatusDistributionBar/WeekTrendBarChart/WeekTrendLineChart
// building blocks, kept separate because a team's real status/repository
// lives on its shared project, not any one member's own page (see
// teamAnalyticsService.getTeamAnalyticsOverview).
function TeamsTab({ teamAnalytics, pendingGroups, pendingGroupsError, campus }) {
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [chartView, setChartView] = useState("bar");

  const bucket = campus === "all" ? teamAnalytics.overall : teamAnalytics.byCampus[campus] || EMPTY_TEAM_BUCKET;
  const scopedTeams =
    campus === "all" ? teamAnalytics.teams : teamAnalytics.teams.filter((team) => team.campus === campus);
  const scopedWeeks = teamAnalytics.weeks.map((week) => deriveTeamWeekForCampus(week, campus));
  const startedCount = bucket.teamsFormed - (bucket.statusCounts["Not Started"] || 0);
  const pendingCount = pendingGroups ? pendingGroups.length : null;

  return (
    <div className="mt-6 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Groups Formed" value={bucket.teamsFormed} />
        <StatCard
          label="Groups Still Waiting"
          value={pendingCount === null ? (pendingGroupsError ? "Unavailable" : "…") : pendingCount}
          tone={pendingCount > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Teams That Have Started"
          value={`${startedCount} (${pct(startedCount, bucket.teamsFormed)})`}
          tone="success"
        />
        <StatCard
          label="Teams With a Repository"
          value={`${bucket.teamsWithRepository} (${pct(bucket.teamsWithRepository, bucket.teamsFormed)})`}
        />
      </div>

      {campus === "all" && pendingCount !== null && (
        <div className="rounded-md border border-warning/30 bg-warning/5 p-4 text-sm text-ink">
          {pendingCount === 0 ? (
            <p>Every group listed in the Group Project sheet has fully registered and formed a team.</p>
          ) : (
            <p>
              <span className="font-medium">{pendingCount}</span> group{pendingCount === 1 ? "" : "s"} listed in the
              Group Project sheet {pendingCount === 1 ? "is" : "are"} still waiting for one or more teammates to
              register before their team can be created. (Shown for all campuses together, since not every listed
              member has signed up yet.)
            </p>
          )}
        </div>
      )}
      {pendingGroupsError && <p className="text-sm text-danger">Unable to load pending groups. Please try again.</p>}

      <section className="rounded-md border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Where Teams Are In Their Project</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Based on each team's shared project, not any single member's own page.
        </p>
        <StatusDistributionBar statusCounts={bucket.statusCounts} total={bucket.teamsFormed} />
      </section>

      <section className="rounded-md border border-surface-border bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">Commit Growth Across Teams</h2>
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
        {scopedWeeks.length === 0 ? (
          <p className="mt-4 text-sm text-ink-muted">No commits have been synchronized yet for any team.</p>
        ) : chartView === "bar" ? (
          <div className="mt-4">
            <WeekTrendBarChart weeks={scopedWeeks} />
          </div>
        ) : (
          <div className="mt-4">
            <WeekTrendLineChart weeks={scopedWeeks} />
          </div>
        )}
      </section>

      <section className="rounded-md border border-surface-border bg-white p-5">
        <h2 className="text-sm font-semibold text-ink">Teams</h2>
        <p className="mt-1 text-xs text-ink-muted">Select a team to see who on it is contributing the most.</p>
        <TeamsTable teams={scopedTeams} selectedTeamId={selectedTeamId} onSelect={setSelectedTeamId} />
        {selectedTeamId && <TeamDrillDown key={selectedTeamId} teamId={selectedTeamId} />}
      </section>
    </div>
  );
}

function AdminAnalyticsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState(null);
  const [projectHealth, setProjectHealth] = useState(null);
  const [projectHealthError, setProjectHealthError] = useState(null);
  const [teamAnalytics, setTeamAnalytics] = useState(null);
  const [teamAnalyticsError, setTeamAnalyticsError] = useState(null);
  const [pendingGroups, setPendingGroups] = useState(null);
  const [pendingGroupsError, setPendingGroupsError] = useState(null);
  const [campusFilter, setCampusFilter] = useState("all");

  useEffect(() => {
    getWeeklyAnalytics()
      .then(setAnalytics)
      .catch((err) => setAnalyticsError(err.message));
    getProjectHealth()
      .then(setProjectHealth)
      .catch((err) => setProjectHealthError(err.message));
    getTeamAnalytics()
      .then(setTeamAnalytics)
      .catch((err) => setTeamAnalyticsError(err.message));
    getMajorProjectPendingGroups()
      .then((data) => setPendingGroups(data.pendingGroups))
      .catch((err) => setPendingGroupsError(err.message));
  }, []);

  if (user && user.role !== "admin" && user.role !== "teacher") {
    return <Navigate to="/" replace />;
  }

  const requestedTab = searchParams.get("tab");
  const activeTab = TABS.some((tab) => tab.id === requestedTab) ? requestedTab : "overview";

  function setActiveTab(tabId) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", tabId);
        return next;
      },
      { replace: true }
    );
  }

  const campusOptions = analytics
    ? [...new Set(analytics.roster.map((student) => student.campus).filter(Boolean))].sort()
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

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-ink">Analytics Dashboard</h1>
            <p className="mt-1 text-sm text-ink-muted">Course health and student engagement, at a glance.</p>
          </div>
          {analytics && (
            <div>
              <label htmlFor="dashboardCampusFilter" className="sr-only">
                Filter by campus
              </label>
              <select
                id="dashboardCampusFilter"
                value={campusFilter}
                onChange={(event) => setCampusFilter(event.target.value)}
                className="rounded-md border border-surface-border px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              >
                <option value="all">All Campuses</option>
                {campusOptions.map((campus) => (
                  <option key={campus} value={campus}>
                    {campus}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {analyticsError && <p className="mt-6 text-sm text-danger">Unable to load analytics. Please try again.</p>}
        {!analyticsError && !analytics && <p className="mt-6 text-sm text-ink-muted">Loading analytics...</p>}

        {analytics && (
          <>
            <div className="mt-6 flex flex-wrap gap-1 rounded border border-surface-border p-0.5 text-xs">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 rounded px-3 py-1.5 font-medium transition-colors ${
                    activeTab === tab.id ? "bg-primary text-white" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {projectHealthError && (activeTab === "overview" || activeTab === "projects") && (
              <p className="mt-4 text-sm text-danger">Unable to load project health data. Please try again.</p>
            )}

            {activeTab === "overview" &&
              (projectHealth ? (
                <OverviewTab analytics={analytics} projectHealth={projectHealth} campus={campusFilter} />
              ) : (
                !projectHealthError && <p className="mt-6 text-sm text-ink-muted">Loading project health data...</p>
              ))}

            {activeTab === "commits" && <CommitActivityTab analytics={analytics} campus={campusFilter} />}

            {activeTab === "projects" &&
              (projectHealth ? (
                <ProjectHealthTab projectHealth={projectHealth} campus={campusFilter} />
              ) : (
                !projectHealthError && <p className="mt-6 text-sm text-ink-muted">Loading project health data...</p>
              ))}

            {activeTab === "students" && <StudentsTab analytics={analytics} campus={campusFilter} />}

            {teamAnalyticsError && activeTab === "teams" && (
              <p className="mt-4 text-sm text-danger">Unable to load team analytics. Please try again.</p>
            )}

            {activeTab === "teams" &&
              (teamAnalytics ? (
                <TeamsTab
                  teamAnalytics={teamAnalytics}
                  pendingGroups={pendingGroups}
                  pendingGroupsError={pendingGroupsError}
                  campus={campusFilter}
                />
              ) : (
                !teamAnalyticsError && <p className="mt-6 text-sm text-ink-muted">Loading team analytics...</p>
              ))}
          </>
        )}
      </main>
    </div>
  );
}

export default AdminAnalyticsPage;
