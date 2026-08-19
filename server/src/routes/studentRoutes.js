const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const studentController = require("../controllers/studentController");

const router = express.Router();

router.get("/", requireAuth, requireRole(ROLES.TEACHER, ROLES.ADMIN), studentController.listStudents);
router.get(
  "/:studentId/projects",
  requireAuth,
  requireRole(ROLES.TEACHER, ROLES.ADMIN),
  studentController.getStudentProjects
);

module.exports = router;
