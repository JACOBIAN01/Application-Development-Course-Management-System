const mongoose = require("mongoose");
const User = require("../models/User");
const projectService = require("../services/projectService");
const { toPublicProject } = require("./projectController");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");

function toPublicStudent(student) {
  return { id: student._id, name: student.name, email: student.email, urn: student.urn || null };
}

async function listStudents(req, res, next) {
  try {
    const students = await User.find({ role: ROLES.STUDENT }).sort({ name: 1 });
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

    const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT });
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

module.exports = { listStudents, getStudentProjects };
