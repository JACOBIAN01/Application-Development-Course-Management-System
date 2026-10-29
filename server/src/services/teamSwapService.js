const mongoose = require("mongoose");
const Team = require("../models/Team");
const Project = require("../models/Project");
const Commit = require("../models/Commit");
const User = require("../models/User");
const CapstoneMark = require("../models/CapstoneMark");
const AppError = require("../utils/AppError");
const columnLetter = require("../utils/sheetColumns");
const { PROJECT_TYPES, TEAM_STATUSES } = require("../constants");
const projectService = require("./projectService");
const marksPortalService = require("./marksPortalService");
const campusService = require("./campusService");
const capstoneMarkService = require("./capstoneMarkService");
const { readRange, updateRange } = require("./googleSheetsClient");

// Admin-run, one-off operation (see scripts/swapTeamMembers.js): student A
// of team A and student B of team B exchange teams, each keeping the
// other's slot. Teams are staff-managed via the Group Project sheet, so
// the sheet's "Dash" rows are rewritten too - otherwise the next "Sync
// Teams" would reject the changed membership.

const DASH_SHEET = "Dash";
const DASH_MEMBER_COLUMNS = [
  { name: 1, urn: 2, github: 3 },
  { name: 4, urn: 5, github: 6 },
  { name: 7, urn: 8, github: 9 },
];

const EMPTY_PROBLEM_STATEMENT = {
  sheetId: null,
  title: null,
  description: null,
  campus: null,
  shared: false,
  selectedAt: null,
  selectedBy: null,
  changedAt: null,
};

const memberId = (entry) => String(entry.student?._id || entry.student);

async function loadSide(groupName, urn) {
  const team = await Team.findOne({ groupName, status: TEAM_STATUSES.ACTIVE });
  if (!team) {
    throw new AppError(`No active team named '${groupName}'.`, 404);
  }
  const student = await User.findOne({ urn: String(urn).trim().toUpperCase() });
  if (!student) {
    throw new AppError(`No student with URN ${urn}.`, 404);
  }
  if (!team.members.some((entry) => memberId(entry) === String(student._id))) {
    throw new AppError(`${student.name} is not a member of '${groupName}'.`, 400);
  }
  const project = await Project.findOne({ student: student._id, type: PROJECT_TYPES.MAJOR_PROJECT });
  if (!project) {
    throw new AppError(`${student.name} has no Major Project.`, 500);
  }
  return { team, student, project };
}

// The mover owns the team's shared work (repository, problem statement,
// commits) when their own Project is the team's primaryProject. That work
// must stay with the team, so it is handed to the first member who is not
// moving. Commit authorship (Commit.student) is left untouched - it is
// historical evidence - only the owning project changes.
async function rehomePrimary(side, session) {
  const { team, student } = side;
  const primary = await Project.findById(team.primaryProject);
  if (!primary || String(primary.student) !== String(student._id)) {
    return null;
  }

  const inheritorId = team.members.map(memberId).find((id) => id !== String(student._id));
  const inheritor = await Project.findOne({ student: inheritorId, type: PROJECT_TYPES.MAJOR_PROJECT });
  if (!inheritor) {
    throw new AppError(`Unable to find a Major Project to re-home '${team.groupName}' to.`, 500);
  }

  await Commit.updateMany({ project: primary._id }, { $set: { project: inheritor._id } }, { session });

  const problemStatement = primary.problemStatement.toObject();
  if (String(problemStatement.selectedBy) === String(student._id)) {
    problemStatement.selectedBy = inheritor.student;
  }
  const shared = {
    repository: primary.repository.toObject(),
    submissionLink: primary.submissionLink.toObject(),
    lastSyncedAt: primary.lastSyncedAt,
    lastSyncStatus: primary.lastSyncStatus,
    lastSyncError: primary.lastSyncError,
  };

  // Clear the donor first so the (sheetId, campus) unique index never
  // sees the statement on two projects at once.
  primary.problemStatement = EMPTY_PROBLEM_STATEMENT;
  primary.repository = { url: null, owner: null, name: null, submittedAt: null, changedAt: null };
  primary.submissionLink = { url: null, submittedAt: null };
  primary.lastSyncedAt = null;
  primary.lastSyncStatus = null;
  primary.lastSyncError = null;
  await primary.save({ session });

  inheritor.problemStatement = problemStatement;
  Object.assign(inheritor, shared);
  await inheritor.save({ session });

  team.primaryProject = inheritor._id;
  return { primary, inheritor };
}

function describeMove(side, other) {
  return `${side.student.name} (${side.student.urn}): '${side.team.groupName}' -> '${other.team.groupName}'`;
}

async function rewriteDashRow(team) {
  const spreadsheetId = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  const rows = await readRange(spreadsheetId, `'${DASH_SHEET}'!A2:A`);
  const index = rows.findIndex((row) => (row[0] || "").trim() === team.groupName);
  if (index === -1) {
    throw new Error(`Row for '${team.groupName}' not found in the ${DASH_SHEET} tab.`);
  }
  const rowNumber = index + 2;

  const users = await User.find({ _id: { $in: team.members.map(memberId) } }).select("name urn");
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const values = Array(9).fill("");
  team.members.forEach((entry, slot) => {
    const user = byId.get(memberId(entry));
    const columns = DASH_MEMBER_COLUMNS[slot];
    values[columns.name - 1] = user?.name || "";
    values[columns.urn - 1] = user?.urn || "";
    values[columns.github - 1] = entry.githubUsername || "";
  });
  await updateRange(spreadsheetId, `'${DASH_SHEET}'!B${rowNumber}:${columnLetter(9)}${rowNumber}`, [values]);
}

async function syncMarksPortalRepoLink(student, team) {
  const primary = await Project.findById(team.primaryProject).select("repository student");
  const campusName = await campusService.getCampusNameById(student.campus);
  if (primary?.repository?.url) {
    await marksPortalService.updateRepositoryLink({
      urn: student.urn,
      name: student.name,
      email: student.email,
      projectType: PROJECT_TYPES.MAJOR_PROJECT,
      repoUrl: primary.repository.url,
      campusName,
    });
  } else {
    await marksPortalService.clearRepositoryLink({
      urn: student.urn,
      projectType: PROJECT_TYPES.MAJOR_PROJECT,
      campusName,
    });
  }
}

// Best-effort mirrors, run after the database change has committed. Returns
// the failures so the caller can report them for manual follow-up.
async function mirrorToSheets(sides) {
  const failures = [];
  const attempt = async (label, fn) => {
    try {
      await fn();
    } catch (error) {
      failures.push(`${label}: ${error.message}`);
    }
  };

  for (const { team } of sides) {
    const fresh = await Team.findById(team._id);
    await attempt(`Dash row '${fresh.groupName}'`, () => rewriteDashRow(fresh));
    await attempt(`Capstone tabs '${fresh.groupName}'`, () => capstoneMarkService.refreshTeamSheetRows(fresh));
  }
  for (const side of sides) {
    const destination = await Team.findById(side.destinationTeamId);
    await attempt(`Marks Portal ${side.student.urn}`, () => syncMarksPortalRepoLink(side.student, destination));
  }
  return failures;
}

async function swapMembers({ teamA: groupNameA, studentA: urnA, teamB: groupNameB, studentB: urnB, dryRun = false }) {
  const a = await loadSide(groupNameA, urnA);
  const b = await loadSide(groupNameB, urnB);

  if (String(a.team._id) === String(b.team._id)) {
    throw new AppError("Both students are in the same team.", 400);
  }
  if (String(a.team.campus) !== String(b.team.campus)) {
    throw new AppError("The two teams belong to different campuses.", 400);
  }
  if (String(a.student.campus) !== String(a.team.campus) || String(b.student.campus) !== String(b.team.campus)) {
    throw new AppError("A student's campus does not match their team's campus.", 400);
  }

  const plan = [describeMove(a, b), describeMove(b, a)];
  for (const side of [a, b]) {
    if (String(side.team.primaryProject) === String(side.project._id)) {
      plan.push(`${side.student.name} owns the shared work of '${side.team.groupName}' - it will be re-homed to a remaining member.`);
    }
  }
  const markCounts = await Promise.all(
    [a, b].map((side) => CapstoneMark.countDocuments({ student: side.student._id, team: side.team._id }))
  );
  plan.push(`Capstone marks moving: ${a.student.name} ${markCounts[0]}, ${b.student.name} ${markCounts[1]}.`);

  if (dryRun) {
    return { plan, failures: [] };
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await rehomePrimary(a, session);
      await rehomePrimary(b, session);

      const slotA = a.team.members.findIndex((entry) => memberId(entry) === String(a.student._id));
      const slotB = b.team.members.findIndex((entry) => memberId(entry) === String(b.student._id));
      const entryA = a.team.members[slotA].toObject();
      const entryB = b.team.members[slotB].toObject();
      a.team.members[slotA] = entryB;
      b.team.members[slotB] = entryA;
      await a.team.save({ session });
      await b.team.save({ session });

      await Project.updateOne({ _id: a.project._id }, { $set: { team: b.team._id } }, { session });
      await Project.updateOne({ _id: b.project._id }, { $set: { team: a.team._id } }, { session });

      await CapstoneMark.updateMany({ student: a.student._id, team: a.team._id }, { $set: { team: b.team._id } }, { session });
      await CapstoneMark.updateMany({ student: b.student._id, team: b.team._id }, { $set: { team: a.team._id } }, { session });
    });
  } finally {
    await session.endSession();
  }

  // Project statuses depend on the shared work that may have just moved.
  const touched = await Project.find({ team: { $in: [a.team._id, b.team._id] } });
  for (const project of touched) {
    await projectService.recalculateStatus(project);
  }

  const failures = await mirrorToSheets([
    { ...a, destinationTeamId: b.team._id },
    { ...b, destinationTeamId: a.team._id },
  ]);
  return { plan, failures };
}

module.exports = { swapMembers };
