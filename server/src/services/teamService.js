const mongoose = require("mongoose");
const Team = require("../models/Team");
const Project = require("../models/Project");
const Commit = require("../models/Commit");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { PROJECT_TYPES, TEAM_STATUSES } = require("../constants");
const projectService = require("./projectService");
const marksPortalService = require("./marksPortalService");
const campusService = require("./campusService");
const githubService = require("./githubService");
const teamRosterService = require("./teamRosterService");
const capstoneMarkService = require("./capstoneMarkService");
const commitSyncService = require("./commitSyncService");

const MEMBER_POPULATE = { path: "members.student", select: "name email urn" };

function memberId(entry) {
  return String(entry.student?._id || entry.student);
}

// A student only ever has one live team - teams are staff-formed via the
// sheet sync (teamRosterService), never self-service, so there is no
// "pending" state to account for here.
async function getMyTeam(student) {
  const team = await Team.findOne({ "members.student": student._id, status: TEAM_STATUSES.ACTIVE });
  if (!team) {
    return null;
  }
  await team.populate(MEMBER_POPULATE);
  return team;
}

function assertActiveMember(team, student) {
  if (team.status !== TEAM_STATUSES.ACTIVE) {
    throw new AppError("This team is not active.", 409);
  }
  if (!team.members.some((entry) => memberId(entry) === String(student._id))) {
    throw new AppError("You do not have access to this team.", 403);
  }
}

// Pushes the shared repository link to the marks portal for every member
// whose own Project doc is NOT the team's primaryProject - the primary
// member's own link is already kept in sync by projectService.submitRepository
// (called against their Project doc directly, see submitTeamRepository below).
async function syncRepositoryLinkForOtherMembers(team, primaryProject) {
  const primaryStudentId = String(primaryProject.student);
  const otherIds = team.members.map(memberId).filter((id) => id !== primaryStudentId);

  for (const otherId of otherIds) {
    const otherStudent = await User.findById(otherId);
    if (!otherStudent?.urn) {
      continue;
    }

    await marksPortalService.updateRepositoryLink({
      urn: otherStudent.urn,
      name: otherStudent.name,
      email: otherStudent.email,
      projectType: PROJECT_TYPES.MAJOR_PROJECT,
      repoUrl: primaryProject.repository.url,
      campusName: await campusService.getCampusNameById(otherStudent.campus),
    });
  }
}

// Either member may submit - it's delegated straight to
// projectService.submitRepository against the team's primaryProject, so
// the existing one-free-submission-plus-one-change limit, GitHub
// verification, and commit-wiping-on-change transaction are all reused
// unchanged and shared naturally by every member (they're the same
// underlying Project doc). Also mirrors the URL into the Group Project
// MasterSheet, matching how it's already mirrored to the Marks Portal.
async function submitTeamRepository(team, url, actingStudent) {
  assertActiveMember(team, actingStudent);

  const primaryProject = await Project.findById(team.primaryProject);
  if (!primaryProject) {
    throw new AppError("Unable to locate this team's project. Contact an admin.", 500);
  }
  const primaryStudent = await User.findById(primaryProject.student);

  const result = await projectService.submitRepository(primaryProject, url, primaryStudent);
  await syncRepositoryLinkForOtherMembers(team, primaryProject);
  await teamRosterService.updateGroupRepositoryLink(team, result.project.repository.url);
  // Shared repo changed - refreshes all 3 members' leading columns in
  // ASD/ISD/DE (best-effort, never fails this request on a Sheets hiccup).
  await capstoneMarkService.refreshTeamSheetRows(team);
  return result;
}

// A team holds one problem statement, stored on the primary Project (like
// the repository) so the per-campus exclusivity lock has a single holder.
// Any active member may make the first pick; afterwards only that member
// may use the one allowed change. Enforced here, not just hidden in the UI.
async function selectTeamProblemStatement(team, sheetId, actingStudent) {
  assertActiveMember(team, actingStudent);

  const primaryProject = await Project.findById(team.primaryProject);
  if (!primaryProject) {
    throw new AppError("Unable to locate this team's project. Contact an admin.", 500);
  }

  const current = primaryProject.problemStatement;
  if (current?.sheetId) {
    const selector = String(current.selectedBy || primaryProject.student);
    if (selector !== String(actingStudent._id)) {
      throw new AppError("Your team has already selected a problem statement. Only the teammate who selected it can change it.", 403);
    }
  }

  return projectService.selectProblemStatement(primaryProject, sheetId, actingStudent);
}

// One shared submission link per team, stored on the primary Project. Any
// active member may submit or update it.
async function submitTeamSubmissionLink(team, url, actingStudent) {
  assertActiveMember(team, actingStudent);

  const primaryProject = await Project.findById(team.primaryProject);
  if (!primaryProject) {
    throw new AppError("Unable to locate this team's project. Contact an admin.", 500);
  }

  return projectService.submitSubmissionLink(primaryProject, url);
}

async function clearTeamRepository(team) {
  const primaryProject = await Project.findById(team.primaryProject);
  if (!primaryProject) {
    throw new AppError("Unable to locate this team's project. Contact an admin.", 500);
  }
  const primaryStudent = await User.findById(primaryProject.student);
  const result = await projectService.clearRepository(primaryProject, primaryStudent);
  await capstoneMarkService.refreshTeamSheetRows(team);
  return result;
}

// Verified against GitHub before being accepted - a typo just means that
// member's commits keep falling back to primaryProject's owner until
// corrected, rather than silently misattributing history to the wrong
// person. Mirrored into the sheet's Member-N GitHub Account column
// (app-authored - see the sheet direction rules in the plan/docs).
async function updateMyGithubUsername(team, student, username) {
  assertActiveMember(team, student);
  await githubService.verifyGithubUser(username);

  const entry = team.members.find((m) => memberId(m) === String(student._id));
  entry.githubUsername = username;
  await team.save();
  await commitSyncService.creditTeamCommits(team);

  await teamRosterService.updateGroupMemberGithubUsername(team, String(student._id), username);
  // Refreshes just this student's row's leading columns in ASD/ISD/DE
  // (best-effort, never fails this request on a Sheets hiccup).
  await capstoneMarkService.refreshStudentSheetRows(team, student._id);
  return team;
}

async function getMemberCommitBreakdown(team) {
  await team.populate(MEMBER_POPULATE);

  if (!team.primaryProject) {
    return team.members.map((entry) => ({
      studentId: entry.student._id || entry.student,
      name: entry.student.name || null,
      commitCount: 0,
      additions: 0,
      deletions: 0,
    }));
  }

  const stats = await Commit.aggregate([
    { $match: { project: team.primaryProject } },
    {
      $group: {
        _id: "$student",
        commitCount: { $sum: 1 },
        additions: { $sum: "$additions" },
        deletions: { $sum: "$deletions" },
      },
    },
  ]);
  const statsByStudent = new Map(stats.map((row) => [String(row._id), row]));

  return team.members.map((entry) => {
    const studentId = entry.student._id || entry.student;
    const row = statsByStudent.get(String(studentId));
    return {
      studentId,
      name: entry.student.name || null,
      commitCount: row?.commitCount || 0,
      additions: row?.additions || 0,
      deletions: row?.deletions || 0,
    };
  });
}

// Admin-triggered (student removed from the course, or their project
// reset): the whole team dissolves - the removed member's slot is
// detached, and so is every remaining member's, since a team's exact
// composition is staff-managed via the sheet and there's no supported way
// for a partial team to keep operating outside it. One deterministically
// chosen remaining member (the first, by member order) inherits the
// repository and captured commit history rather than losing it - if the
// removed student's own Project was the team's primaryProject (the one
// actually holding the Commit rows), those rows are re-pointed at that
// member first - a one-time move, not a resync, so no commits are ever
// re-fetched or duplicated. An admin can re-form a corrected team by
// fixing the sheet row and re-running "Sync Teams".
async function dissolveTeam(team, { removedStudentId, reason }) {
  if (team.status !== TEAM_STATUSES.ACTIVE) {
    return;
  }

  const remainingIds = team.members.map(memberId).filter((id) => id !== String(removedStudentId));
  if (remainingIds.length === 0) {
    return;
  }
  const inheritorId = remainingIds[0];

  const [primaryProject, removedProject, ...remainingProjects] = await Promise.all([
    Project.findById(team.primaryProject),
    Project.findOne({ student: removedStudentId, type: PROJECT_TYPES.MAJOR_PROJECT }),
    ...remainingIds.map((id) => Project.findOne({ student: id, type: PROJECT_TYPES.MAJOR_PROJECT })),
  ]);

  const inheritorProject = remainingProjects.find((project) => project && String(project.student) === inheritorId);

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (
        primaryProject &&
        String(primaryProject.student) === String(removedStudentId) &&
        inheritorProject
      ) {
        await Commit.updateMany(
          { project: primaryProject._id },
          { $set: { project: inheritorProject._id, student: inheritorProject.student } },
          { session }
        );
        inheritorProject.repository = primaryProject.repository;
        inheritorProject.submissionLink = primaryProject.submissionLink;
        inheritorProject.lastSyncedAt = primaryProject.lastSyncedAt;
        inheritorProject.lastSyncStatus = primaryProject.lastSyncStatus;
        inheritorProject.lastSyncError = primaryProject.lastSyncError;
      }

      for (const project of remainingProjects) {
        if (project) {
          project.team = null;
          await project.save({ session });
        }
      }
      if (removedProject) {
        removedProject.team = null;
        await removedProject.save({ session });
      }

      team.status = TEAM_STATUSES.DISSOLVED;
      team.dissolvedAt = new Date();
      team.dissolvedReason = reason || null;
      await team.save({ session });
    });
  } finally {
    await session.endSession();
  }
}

async function getTeamForProject(project) {
  if (!project.team) {
    return null;
  }
  return Team.findById(project.team).populate(MEMBER_POPULATE);
}

async function getActiveTeamForProject(project) {
  if (project.type !== PROJECT_TYPES.MAJOR_PROJECT) {
    return null;
  }
  const team = await getTeamForProject(project);
  return team && team.status === TEAM_STATUSES.ACTIVE ? team : null;
}

// Every member must see the same repository/commit/status data. The
// primary member's own Project doc already has it (it IS the source of
// truth); every other member's doc is read through to the primary's
// current state here, purely for display - nothing is written back to a
// non-primary Project.
async function resolveDisplayContext(project, commitCount) {
  if (project.type !== PROJECT_TYPES.MAJOR_PROJECT || !project.team) {
    return { displaySource: project, commitCount, team: null };
  }

  const team = await getTeamForProject(project);
  if (!team || team.status !== TEAM_STATUSES.ACTIVE) {
    return { displaySource: project, commitCount, team: null };
  }
  if (String(team.primaryProject) === String(project._id)) {
    return { displaySource: project, commitCount, team };
  }

  const primary = await Project.findById(team.primaryProject);
  if (!primary) {
    return { displaySource: project, commitCount, team };
  }
  const primaryResult = await projectService.recalculateStatus(primary);
  return { displaySource: primaryResult.project, commitCount: primaryResult.commitCount, team };
}

module.exports = {
  getMyTeam,
  submitTeamRepository,
  selectTeamProblemStatement,
  clearTeamRepository,
  updateMyGithubUsername,
  getMemberCommitBreakdown,
  dissolveTeam,
  getTeamForProject,
  getActiveTeamForProject,
  resolveDisplayContext,
  submitTeamSubmissionLink,
};
