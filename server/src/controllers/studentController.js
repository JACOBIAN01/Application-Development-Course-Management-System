const mongoose = require("mongoose");
const User = require("../models/User");
const Project = require("../models/Project");
const projectService = require("../services/projectService");
const studentService = require("../services/studentService");
const studentMarksService = require("../services/studentMarksService");
const majorProjectMarksService = require("../services/majorProjectMarksService");
const vivaService = require("../services/vivaService");
const projectBreakdownService = require("../services/projectBreakdownService");
const teamService = require("../services/teamService");
const Team = require("../models/Team");
const { TEAM_STATUSES } = require("../constants");
const { toPublicProject, toPublicProjectWithTeamContext } = require("./projectController");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");

const MIN_PASSWORD_LENGTH = 8;

function toPublicStudent(student) {
  return {
    id: student._id,
    name: student.name,
    email: student.email,
    urn: student.urn || null,
    campus: student.campus?.name || null,
  };
}

async function listStudents(req, res, next) {
  try {
    const students = await User.find({ role: ROLES.STUDENT }).sort({ name: 1 }).populate("campus", "name");
    res.json({ students: students.map(toPublicStudent) });
  } catch (error) {
    next(error);
  }
}

async function getStudentProjects(req, res, next) {
  try {
    const { studentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      throw new AppError("Student not found.", 404);
    }

    const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT }).populate("campus", "name");
    if (!student) {
      throw new AppError("Student not found.", 404);
    }

    const results = await projectService.listStudentProjects(studentId);
    const projects = await Promise.all(
      results.map(({ project, commitCount }) => toPublicProjectWithTeamContext(project, commitCount))
    );

    res.json({ student: toPublicStudent(student), projects });
  } catch (error) {
    next(error);
  }
}

// Read-only staff view of one student's marks: the same numbers the
// student sees on their Marks Portal. Each sheet-backed part fails on its
// own, so one unreachable sheet never hides the rest.
async function getStudentMarks(req, res, next) {
  try {
    const { studentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      throw new AppError("Student not found.", 404);
    }

    const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT }).populate("campus", "name");
    if (!student) {
      throw new AppError("Student not found.", 404);
    }

    const campusName = student.campus?.name || null;
    const [marksResult, vivaResult, majorProjectResult, breakdownsResult] = await Promise.allSettled([
      studentMarksService.getStudentMarks(student),
      vivaService.getVivaMarks(student.urn, campusName),
      majorProjectMarksService.getMajorProjectMarks(student.urn),
      // Staff also get the reviewer's own remarks alongside the student version.
      projectBreakdownService.getProjectBreakdowns(student.urn, campusName, { includeStaffRemarks: true }),
    ]);

    // Only AppError messages are written for users; anything else stays in the logs.
    const errorMessage = (result) => {
      if (result.status !== "rejected") return null;
      if (result.reason instanceof AppError) return result.reason.message;
      console.error("Student marks lookup failed:", result.reason);
      return "Unable to load marks. Please try again.";
    };

    res.json({
      student: toPublicStudent(student),
      marks: marksResult.status === "fulfilled" ? marksResult.value.marks : null,
      marksError: errorMessage(marksResult),
      viva: vivaResult.status === "fulfilled" ? vivaResult.value : null,
      vivaError: errorMessage(vivaResult),
      majorProject: majorProjectResult.status === "fulfilled" ? majorProjectResult.value : null,
      majorProjectError: errorMessage(majorProjectResult),
      breakdowns: breakdownsResult.status === "fulfilled" ? breakdownsResult.value : null,
      breakdownsError: errorMessage(breakdownsResult),
    });
  } catch (error) {
    next(error);
  }
}

// Shared lookup for the admin-only per-project cleanup actions below -
// scopes the project to the given studentId (not the admin's own
// identity), so an admin can only touch a project by also naming the
// correct owning student in the URL.
async function loadStudentProject(studentId, projectId) {
  if (!mongoose.Types.ObjectId.isValid(studentId) || !mongoose.Types.ObjectId.isValid(projectId)) {
    throw new AppError("Project not found.", 404);
  }

  const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT });
  if (!student) {
    throw new AppError("Student not found.", 404);
  }

  const project = await Project.findOne({ _id: projectId, student: studentId });
  if (!project) {
    throw new AppError("Project not found.", 404);
  }

  return { student, project };
}

// Both cleanup actions below operate on the student's own Project doc, but
// a teamed Major Project's real repository/commits live on the team's
// primaryProject instead (see teamService). Resolves the active Team for
// `project`, if any, so callers can redirect to the team-aware path rather
// than silently touching a project field that was never actually in use.
async function loadActiveTeam(project) {
  if (!project.team) {
    return null;
  }
  const team = await Team.findById(project.team);
  return team && team.status === TEAM_STATUSES.ACTIVE ? team : null;
}

async function clearProjectRepository(req, res, next) {
  try {
    const { studentId, projectId } = req.params;
    const { student, project } = await loadStudentProject(studentId, projectId);

    const team = await loadActiveTeam(project);
    if (team) {
      await teamService.clearTeamRepository(team);
    } else {
      await projectService.clearRepository(project, student);
    }

    // Re-fetch rather than reuse the in-memory `project`/`updatedProject`:
    // for a teamed project, clearTeamRepository just wrote to a different
    // document instance (the team's primaryProject), so this document's
    // own in-memory copy is stale.
    const freshProject = await Project.findById(projectId);
    const { commitCount } = await projectService.recalculateStatus(freshProject);
    const publicProject = await toPublicProjectWithTeamContext(freshProject, commitCount);
    res.json({ project: publicProject });
  } catch (error) {
    next(error);
  }
}

async function resetProject(req, res, next) {
  try {
    const { studentId, projectId } = req.params;
    const { student, project } = await loadStudentProject(studentId, projectId);

    // Resetting one teamed student's project slot means they're leaving
    // the team, not that the team's evaluation evidence should vanish -
    // dissolve first (migrating the repository/commits to the remaining
    // teammate) so the reset below only ever wipes this now-standalone
    // project. Re-fetches afterward since dissolveTeam wrote `team: null`
    // via a separate document instance - the in-memory `project` here is
    // otherwise stale and would silently re-save the old team reference.
    const team = await loadActiveTeam(project);
    let targetProject = project;
    if (team) {
      await teamService.dissolveTeam(team, { removedStudentId: studentId, reason: "admin-reset" });
      targetProject = await Project.findById(projectId);
    }

    const { project: updatedProject, commitCount } = await projectService.resetProject(targetProject, student);
    res.json({ project: toPublicProject(updatedProject, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function removeStudent(req, res, next) {
  try {
    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      throw new AppError("Student not found.", 404);
    }

    await studentService.removeStudent(studentId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { studentId } = req.params;
    const { newPassword } = req.body;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      throw new AppError("Student not found.", 404);
    }
    if (newPassword && newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
    }

    const password = await studentService.resetStudentPassword(studentId, newPassword || undefined);
    res.json({ password });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listStudents,
  getStudentProjects,
  getStudentMarks,
  clearProjectRepository,
  resetProject,
  removeStudent,
  resetPassword,
};
