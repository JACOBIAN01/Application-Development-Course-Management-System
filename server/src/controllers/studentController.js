const mongoose = require("mongoose");
const User = require("../models/User");
const Project = require("../models/Project");
const projectService = require("../services/projectService");
const studentService = require("../services/studentService");
const { toPublicProject } = require("./projectController");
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

    res.json({
      student: toPublicStudent(student),
      projects: results.map(({ project, commitCount }) => toPublicProject(project, commitCount)),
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

async function clearProjectRepository(req, res, next) {
  try {
    const { studentId, projectId } = req.params;
    const { student, project } = await loadStudentProject(studentId, projectId);

    const { project: updatedProject, commitCount } = await projectService.clearRepository(project, student);
    res.json({ project: toPublicProject(updatedProject, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function resetProject(req, res, next) {
  try {
    const { studentId, projectId } = req.params;
    const { student, project } = await loadStudentProject(studentId, projectId);

    const { project: updatedProject, commitCount } = await projectService.resetProject(project, student);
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
  clearProjectRepository,
  resetProject,
  removeStudent,
  resetPassword,
};
