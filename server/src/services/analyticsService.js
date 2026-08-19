const User = require("../models/User");
const Commit = require("../models/Commit");
const { ROLES } = require("../constants");
const { groupByWeek } = require("../utils/weekGrouping");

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
  const students = await User.find({ role: ROLES.STUDENT }).select("name").sort({ name: 1 });
  const roster = students.map((student) => ({ id: student._id.toString(), name: student.name }));

  const commits = await Commit.find().select("student committedAt").sort({ committedAt: 1 });

  if (commits.length === 0) {
    return {
      totalStudents: roster.length,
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
    for (const commit of week.items) {
      const studentId = commit.student.toString();
      counts.set(studentId, (counts.get(studentId) || 0) + 1);
    }

    const studentsCommitted = roster
      .filter((student) => counts.has(student.id))
      .map((student) => ({ id: student.id, name: student.name, commitCount: counts.get(student.id) }));

    const studentsNotCommitted = roster.filter((student) => !counts.has(student.id));

    const comparedToPreviousWeek = roster
      .map((student) => {
        const thisWeekCount = counts.get(student.id) || 0;
        const previousWeekCount = previousCounts.get(student.id) || 0;
        const trend = trendFor(thisWeekCount, previousWeekCount);
        return trend ? { id: student.id, name: student.name, thisWeekCount, previousWeekCount, trend } : null;
      })
      .filter(Boolean);

    previousCounts = counts;

    return {
      weekNumber: week.weekNumber,
      startDate: week.startDate,
      endDate: week.endDate,
      totalCommits: week.items.length,
      uniqueStudentsCommitted: counts.size,
      studentsCommitted,
      studentsNotCommitted,
      comparedToPreviousWeek,
    };
  });

  return {
    totalStudents: roster.length,
    studentsWithNoCommitsEver,
    weeks: weekSummaries,
  };
}

module.exports = { getWeeklyAnalytics };
