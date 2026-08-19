const mongoose = require("mongoose");
const Project = require("../models/Project");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");

async function loadProject(req, res, next) {
  try {
    const { projectId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      throw new AppError("Project not found.", 404);
    }

    const project = await Project.findById(projectId);
    if (!project) {
      throw new AppError("Project not found.", 404);
    }

    req.project = project;
    next();
  } catch (error) {
    next(error);
  }
}

function isOwner(req) {
  return (
    req.user.role === ROLES.STUDENT &&
    req.project.student.toString() === req.user._id.toString()
  );
}

// Only the owning student may modify their project (e.g. select a problem
// statement, submit a repository). Must run after loadProject.
function requireProjectOwner(req, res, next) {
  if (!isOwner(req)) {
    return next(new AppError("You do not have access to this project.", 403));
  }
  next();
}

// The owning student, or any teacher/admin, may view a project. Teachers and
// admins have read-only visibility across all projects. Must run after loadProject.
function requireProjectAccess(req, res, next) {
  const canView =
    isOwner(req) || req.user.role === ROLES.TEACHER || req.user.role === ROLES.ADMIN;

  if (!canView) {
    return next(new AppError("You do not have access to this project.", 403));
  }
  next();
}

module.exports = { loadProject, requireProjectOwner, requireProjectAccess };
