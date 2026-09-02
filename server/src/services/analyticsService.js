const User = require("../models/User");
const Commit = require("../models/Commit");
const Project = require("../models/Project");
const { ROLES, PROJECT_STATUSES } = require("../constants");
const { groupByWeek } = require("../utils/weekGrouping");
const problemStatementService = require("./problemStatementService");

// null means "no activity in either week" - not worth reporting, so callers
// filter these out rather than showing every idle student every week.
function trendFor(thisCount, previousCount) {
  if (previousCount === 0 && thisCount === 0) {
    return null;
  }
  if (previousCount === 0) {
    return "new";
  }
  if (thisCount === 0) {
    return "stopped";
  }
  if (thisCount > previousCount) {
    return "more";
  }
  if (thisCount < previousCount) {
    return "fewer";
  }
  return "same";
}

// Cross-student aggregation, reusing Phase 10's week-bucketing utility with
// a shared/global reference date (the earliest commit system-wide) instead
// of a per-project one - this is the forward-compatibility Phase 10 was
// built for, and needed no changes to get here.
async function getWeeklyAnalytics() {
  const students = await User.find({ role: ROLES.STUDENT })
    .select("name campus")
    .populate("campus", "name")
    .sort({ name: 1 });
  const roster = students.map((student) => ({
    id: student._id.toString(),
    name: student.name,
    campus: student.campus?.name || null,
  }));

  const commits = await Commit.find()
    .select("student committedAt additions deletions filesChanged")
    .sort({ committedAt: 1 });

  if (commits.length === 0) {
    return {
      totalStudents: roster.length,
      roster,
      studentsWithNoCommitsEver: roster,
      weeks: [],
    };
  }

  const weeks = groupByWeek(commits, (commit) => commit.committedAt, commits[0].committedAt);

  const studentsEverCommitted = new Set(commits.map((commit) => commit.student.toString()));
  const studentsWithNoCommitsEver = roster.filter((student) => !studentsEverCommitted.has(student.id));

  let previousCounts = new Map();
  const weekSummaries = weeks.map((week) => {
    const counts = new Map();
    const changeStats = new Map();
    let totalAdditions = 0;
    let totalDeletions = 0;
    let totalFilesChanged = 0;
    for (const commit of week.items) {
      const studentId = commit.student.toString();
      counts.set(studentId, (counts.get(studentId) || 0) + 1);
      const stats = changeStats.get(studentId) || { additions: 0, deletions: 0, filesChanged: 0 };
      stats.additions += commit.additions || 0;
      stats.deletions += commit.deletions || 0;
      stats.filesChanged += commit.filesChanged || 0;
      changeStats.set(studentId, stats);
      totalAdditions += commit.additions || 0;
      totalDeletions += commit.deletions || 0;
      totalFilesChanged += commit.filesChanged || 0;
    }

    const studentsCommitted = roster
      .filter((student) => counts.has(student.id))
      .map((student) => ({
        id: student.id,
        name: student.name,
        campus: student.campus,
        commitCount: counts.get(student.id),
        additions: changeStats.get(student.id).additions,
        deletions: changeStats.get(student.id).deletions,
        filesChanged: changeStats.get(student.id).filesChanged,
      }));

    const studentsNotCommitted = roster.filter((student) => !counts.has(student.id));

    const comparedToPreviousWeek = roster
      .map((student) => {
        const thisWeekCount = counts.get(student.id) || 0;
        const previousWeekCount = previousCounts.get(student.id) || 0;
        const trend = trendFor(thisWeekCount, previousWeekCount);
        return trend
          ? { id: student.id, name: student.name, campus: student.campus, thisWeekCount, previousWeekCount, trend }
          : null;
      })
      .filter(Boolean);

    previousCounts = counts;

    return {
      weekNumber: week.weekNumber,
      startDate: week.startDate,
      endDate: week.endDate,
      totalCommits: week.items.length,
      uniqueStudentsCommitted: counts.size,
      totalAdditions,
      totalDeletions,
      totalFilesChanged,
      studentsCommitted,
      studentsNotCommitted,
      comparedToPreviousWeek,
    };
  });

  return {
    totalStudents: roster.length,
    roster,
    studentsWithNoCommitsEver,
    weeks: weekSummaries,
  };
}

function emptyProjectHealthBucket() {
  const statusCounts = {};
  Object.values(PROJECT_STATUSES).forEach((status) => {
    statusCounts[status] = 0;
  });
  return {
    totalProjects: 0,
    statusCounts,
    repositorySubmittedCount: 0,
    aiChatHistoryLinkSubmittedCount: 0,
    syncErrorCount: 0,
    problemStatementsClaimed: 0,
  };
}

// Project-level health snapshot, grouped by the owning student's current
// campus (except problem-statement claims, which use the campus snapshot
// taken at selection time - see Project.problemStatement.campus - for
// consistency with projectService.getChosenSheetIdsForCampus).
async function getProjectHealth() {
  const projects = await Project.find()
    .select(
      "status repository.submittedAt aiChatHistoryLink.submittedAt lastSyncStatus lastSyncError problemStatement.sheetId problemStatement.shared problemStatement.campus type student"
    )
    .populate({ path: "student", select: "name campus", populate: { path: "campus", select: "name" } })
    .populate({ path: "problemStatement.campus", select: "name" });

  const overall = emptyProjectHealthBucket();
  const byCampus = {};
  const syncErrors = [];

  function bucketFor(campusName) {
    if (!campusName) {
      return null;
    }
    if (!byCampus[campusName]) {
      byCampus[campusName] = emptyProjectHealthBucket();
    }
    return byCampus[campusName];
  }

  for (const project of projects) {
    const studentCampusName = project.student?.campus?.name || null;
    const bucket = bucketFor(studentCampusName);

    overall.totalProjects += 1;
    overall.statusCounts[project.status] = (overall.statusCounts[project.status] || 0) + 1;
    if (bucket) {
      bucket.totalProjects += 1;
      bucket.statusCounts[project.status] = (bucket.statusCounts[project.status] || 0) + 1;
    }

    if (project.repository?.submittedAt) {
      overall.repositorySubmittedCount += 1;
      if (bucket) {
        bucket.repositorySubmittedCount += 1;
      }
    }

    if (project.aiChatHistoryLink?.submittedAt) {
      overall.aiChatHistoryLinkSubmittedCount += 1;
      if (bucket) {
        bucket.aiChatHistoryLinkSubmittedCount += 1;
      }
    }

    if (project.lastSyncStatus === "error") {
      overall.syncErrorCount += 1;
      if (bucket) {
        bucket.syncErrorCount += 1;
      }
      syncErrors.push({
        projectId: project._id.toString(),
        studentId: project.student?._id?.toString() || null,
        studentName: project.student?.name || null,
        campus: studentCampusName,
        projectType: project.type,
        lastSyncError: project.lastSyncError,
      });
    }

    const isClaimed = typeof project.problemStatement?.sheetId === "string" && !project.problemStatement?.shared;
    if (isClaimed) {
      overall.problemStatementsClaimed += 1;
      const claimBucket = bucketFor(project.problemStatement.campus?.name || null);
      if (claimBucket) {
        claimBucket.problemStatementsClaimed += 1;
      }
    }
  }

  // The problem statement bank is a single shared pool (not divided per
  // campus - see problemStatementService.js), so this is one global number
  // rather than something computed per bucket above. A Sheets failure here
  // must not fail the rest of the dashboard (see integration error-isolation
  // rules), so it's reported as unavailable rather than thrown.
  let problemStatementBankSize = null;
  try {
    const problemStatements = await problemStatementService.readAll();
    problemStatementBankSize = problemStatements.filter(
      (ps) => ps.status !== problemStatementService.SHARED
    ).length;
  } catch (error) {
    console.error("Unable to load problem statement bank size for analytics:", error.message);
  }

  return { overall, byCampus, problemStatementBankSize, syncErrors };
}

module.exports = { getWeeklyAnalytics, getProjectHealth };
