const teamService = require("../services/teamService");
const projectService = require("../services/projectService");
const githubService = require("../services/githubService");
const capstoneMarkService = require("../services/capstoneMarkService");
const Project = require("../models/Project");
const AppError = require("../utils/AppError");
const { ROLES, MARK_SUBJECTS } = require("../constants");

const TEAM_POPULATE = { path: "members.student", select: "name email urn" };

function toPublicUserRef(userDoc) {
  if (!userDoc) return null;
  return { id: userDoc._id, name: userDoc.name, email: userDoc.email, urn: userDoc.urn || null };
}

function toPublicTeam(team) {
  return {
    id: team._id,
    status: team.status,
    groupName: team.groupName,
    members: team.members.map((entry) => ({
      ...toPublicUserRef(entry.student),
      githubUsername: entry.githubUsername || null,
    })),
    marks: {
      components: team.marks?.components ? Object.fromEntries(team.marks.components) : {},
      final: team.marks?.final ?? null,
    },
  };
}

function formatRepositoryPayload(project, commitCount) {
  return {
    repository: project?.repository?.submittedAt
      ? {
          url: project.repository.url,
          submittedAt: project.repository.submittedAt,
          canChange: !project.repository.changedAt,
        }
      : null,
    commitCount,
    lastSyncedAt: project?.lastSyncedAt || null,
    lastSyncStatus: project?.lastSyncStatus || null,
    lastSyncError: project?.lastSyncStatus === "error" ? project.lastSyncError : null,
  };
}

async function getMyTeam(req, res, next) {
  try {
    const team = await teamService.getMyTeam(req.user);
    res.json({ team: team ? toPublicTeam(team) : null });
  } catch (error) {
    next(error);
  }
}

async function getTeam(req, res, next) {
  try {
    await req.team.populate(TEAM_POPULATE);
    const team = req.team;

    let primary = null;
    let commitCount = 0;
    if (team.primaryProject) {
      primary = await Project.findById(team.primaryProject);
      if (primary) {
        const result = await projectService.recalculateStatus(primary);
        primary = result.project;
        commitCount = result.commitCount;
      }
    }

    res.json({
      team: toPublicTeam(team),
      ...formatRepositoryPayload(primary, commitCount),
    });
  } catch (error) {
    next(error);
  }
}

async function submitRepository(req, res, next) {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      throw new AppError("A repository URL is required.", 400);
    }
    const { project, commitCount } = await teamService.submitTeamRepository(req.team, url, req.user);
    res.json(formatRepositoryPayload(project, commitCount));
  } catch (error) {
    next(error);
  }
}

async function verifyRepository(req, res, next) {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      throw new AppError("A repository URL is required.", 400);
    }
    const repository = await githubService.verifyRepositoryUrl(url);
    res.json({ repository });
  } catch (error) {
    next(error);
  }
}

async function updateGithubUsername(req, res, next) {
  try {
    const { username } = req.body;
    if (!username || typeof username !== "string") {
      throw new AppError("A GitHub username is required.", 400);
    }
    const team = await teamService.updateMyGithubUsername(req.team, req.user, username);
    await team.populate(TEAM_POPULATE);
    res.json({ team: toPublicTeam(team) });
  } catch (error) {
    next(error);
  }
}

async function updateMarks(req, res, next) {
  try {
    const { components, final } = req.body;
    const team = await teamService.updateTeamMarks(req.team, { components, final });
    await team.populate(TEAM_POPULATE);
    res.json({ team: toPublicTeam(team) });
  } catch (error) {
    next(error);
  }
}

async function getCommitBreakdown(req, res, next) {
  try {
    const breakdown = await teamService.getMemberCommitBreakdown(req.team);
    res.json({ breakdown });
  } catch (error) {
    next(error);
  }
}

// Converts a CapstoneMark's Mongoose Maps to plain objects for the JSON
// response - mirrors toPublicTeam's existing handling of marks.components.
function toPublicCapstoneMark(mark) {
  return {
    id: mark._id,
    student: mark.student,
    subject: mark.subject,
    components: mark.components ? Object.fromEntries(mark.components) : {},
    final: mark.final ?? null,
    remarks: mark.remarks ?? null,
    deStacks: mark.deStacks || [],
    deSubScores: {
      rdbms: mark.deSubScores?.rdbms ? Object.fromEntries(mark.deSubScores.rdbms) : {},
      orm: mark.deSubScores?.orm ? Object.fromEntries(mark.deSubScores.orm) : {},
      mongodb: mark.deSubScores?.mongodb ? Object.fromEntries(mark.deSubScores.mongodb) : {},
    },
  };
}

// A student sees only their own record(s) - staff (admin/teacher) get the
// full up-to-9-record team breakdown. requireTeamViewAccess already
// ensures the requester is either an active member of this team or
// staff; this narrows a member's own view to their own records only.
async function getCapstoneMarks(req, res, next) {
  try {
    let marks = await capstoneMarkService.getTeamCapstoneMarks(req.team._id);
    if (req.user.role === ROLES.STUDENT) {
      marks = marks.filter((m) => String(m.student) === String(req.user._id));
    }
    res.json({ marks: marks.map(toPublicCapstoneMark) });
  } catch (error) {
    next(error);
  }
}

async function updateCapstoneMarks(req, res, next) {
  try {
    const { studentId, subject } = req.params;
    if (!Object.values(MARK_SUBJECTS).includes(subject)) {
      throw new AppError("Invalid subject.", 400);
    }
    const isMember = req.team.members.some((entry) => String(entry.student?._id || entry.student) === String(studentId));
    if (!isMember) {
      throw new AppError("That student is not a member of this team.", 400);
    }

    const mark =
      subject === MARK_SUBJECTS.DE
        ? await capstoneMarkService.updateDeMarks(req.team, studentId, req.body)
        : await capstoneMarkService.updateFlatSubjectMarks(req.team, studentId, subject, req.body);

    res.json({ mark: toPublicCapstoneMark(mark) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getMyTeam,
  getTeam,
  submitRepository,
  verifyRepository,
  updateGithubUsername,
  updateMarks,
  getCommitBreakdown,
  getCapstoneMarks,
  updateCapstoneMarks,
};
