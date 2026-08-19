const Commit = require("../models/Commit");
const { groupByWeek } = require("../utils/weekGrouping");

function toTimelineCommit(commit) {
  return {
    sha: commit.sha,
    message: commit.message,
    author: commit.author.name,
    committedAt: commit.committedAt,
    url: commit.url,
    additions: commit.additions,
    deletions: commit.deletions,
    filesChanged: commit.filesChanged,
  };
}

// Purely derived from captured commits - no separate timeline data is
// stored. Weeks are relative to this project's own first commit.
async function getProjectTimeline(projectId) {
  const commits = await Commit.find({ project: projectId }).sort({ committedAt: 1 });

  if (commits.length === 0) {
    return [];
  }

  const weeks = groupByWeek(commits, (commit) => commit.committedAt, commits[0].committedAt);

  return weeks.map((week) => ({
    weekNumber: week.weekNumber,
    startDate: week.startDate,
    endDate: week.endDate,
    commitCount: week.items.length,
    commits: week.items.map(toTimelineCommit),
  }));
}

module.exports = { getProjectTimeline };
