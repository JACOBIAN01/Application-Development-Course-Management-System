const Team = require("../models/Team");
const Commit = require("../models/Commit");
const { TEAM_STATUSES, PROJECT_STATUSES } = require("../constants");
const { groupByWeek } = require("../utils/weekGrouping");

function emptyTeamBucket() {
  const statusCounts = {};
  Object.values(PROJECT_STATUSES).forEach((status) => {
    statusCounts[status] = 0;
  });
  return {
    teamsFormed: 0,
    teamsWithRepository: 0,
    statusCounts,
    totalCommits: 0,
    totalAdditions: 0,
    totalDeletions: 0,
  };
}

// Team-level counterpart to analyticsService.getProjectHealth/getWeeklyAnalytics:
// same plain-JS-loop style, same overall/byCampus shape, same groupByWeek
// utility - scoped to Major Project TEAMS instead of individual students.
// A team's authoritative status/repository is its primaryProject's (see
// Team.js's own comment on primaryProject) - never a non-primary member's
// own stale Project, which is what makes the existing analytics misleading
// for teams today.
async function getTeamAnalyticsOverview() {
  const teams = await Team.find({ status: TEAM_STATUSES.ACTIVE })
    .select("groupName campus members primaryProject createdAt")
    .populate({ path: "campus", select: "name" })
    .populate({ path: "primaryProject", select: "status repository.submittedAt repository.url" });

  const overall = emptyTeamBucket();
  const byCampus = {};
  const teamSummaries = [];
  const projectIdToTeamId = new Map();
  const teamIdToSummary = new Map();

  function bucketFor(campusName) {
    if (!campusName) {
      return null;
    }
    if (!byCampus[campusName]) {
      byCampus[campusName] = emptyTeamBucket();
    }
    return byCampus[campusName];
  }

  for (const team of teams) {
    // Defensive only: campus/primaryProject are always populated by
    // teamRosterService.syncOneRow at creation time - a legacy/corrupted
    // doc shouldn't crash this dashboard, just fall back sensibly.
    const campusName = team.campus?.name || null;
    const bucket = bucketFor(campusName);
    const status = team.primaryProject?.status || PROJECT_STATUSES.NOT_STARTED;

    overall.teamsFormed += 1;
    overall.statusCounts[status] += 1;
    if (bucket) {
      bucket.teamsFormed += 1;
      bucket.statusCounts[status] += 1;
    }

    if (team.primaryProject?.repository?.submittedAt) {
      overall.teamsWithRepository += 1;
      if (bucket) {
        bucket.teamsWithRepository += 1;
      }
    }

    const teamId = team._id.toString();
    const summary = {
      id: teamId,
      groupName: team.groupName,
      campus: campusName,
      status,
      memberCount: team.members.length,
      repositoryUrl: team.primaryProject?.repository?.url || null,
      formedAt: team.createdAt,
    };
    teamSummaries.push(summary);
    teamIdToSummary.set(teamId, summary);
    if (team.primaryProject) {
      projectIdToTeamId.set(String(team.primaryProject._id), teamId);
    }
  }

  const primaryProjectIds = [...projectIdToTeamId.keys()];
  const commits = await Commit.find({ project: { $in: primaryProjectIds } })
    .select("project committedAt additions deletions")
    .sort({ committedAt: 1 });

  for (const commit of commits) {
    overall.totalCommits += 1;
    overall.totalAdditions += commit.additions || 0;
    overall.totalDeletions += commit.deletions || 0;
    const teamId = projectIdToTeamId.get(String(commit.project));
    const bucket = bucketFor(teamIdToSummary.get(teamId)?.campus);
    if (bucket) {
      bucket.totalCommits += 1;
      bucket.totalAdditions += commit.additions || 0;
      bucket.totalDeletions += commit.deletions || 0;
    }
  }

  const weeks =
    commits.length === 0
      ? []
      : groupByWeek(commits, (c) => c.committedAt, commits[0].committedAt).map((week) => {
          const perTeam = new Map();
          for (const commit of week.items) {
            const teamId = projectIdToTeamId.get(String(commit.project));
            if (!teamId) {
              continue;
            }
            const stats = perTeam.get(teamId) || { commitCount: 0, additions: 0, deletions: 0 };
            stats.commitCount += 1;
            stats.additions += commit.additions || 0;
            stats.deletions += commit.deletions || 0;
            perTeam.set(teamId, stats);
          }
          const teamsCommitted = [...perTeam.entries()].map(([teamId, stats]) => ({
            teamId,
            groupName: teamIdToSummary.get(teamId).groupName,
            campus: teamIdToSummary.get(teamId).campus,
            ...stats,
          }));
          return {
            weekNumber: week.weekNumber,
            startDate: week.startDate,
            endDate: week.endDate,
            totalCommits: week.items.length,
            totalAdditions: teamsCommitted.reduce((sum, t) => sum + t.additions, 0),
            totalDeletions: teamsCommitted.reduce((sum, t) => sum + t.deletions, 0),
            teamsCommitted,
          };
        });

  return { overall, byCampus, weeks, teams: teamSummaries };
}

module.exports = { getTeamAnalyticsOverview };
