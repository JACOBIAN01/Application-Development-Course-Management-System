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
router.get(
  "/:studentId/marks",
  requireAuth,
  requireRole(ROLES.TEACHER, ROLES.ADMIN),
  studentController.getStudentMarks
);

// Destructive admin-only cleanup actions (Phase 25) - teachers never get
// these, only the read-only routes above.
router.post(
  "/:studentId/projects/:projectId/clear-repository",
  requireAuth,
  requireRole(ROLES.ADMIN),
  studentController.clearProjectRepository
);
router.post(
  "/:studentId/projects/:projectId/reset",
  requireAuth,
  requireRole(ROLES.ADMIN),
  studentController.resetProject
);
router.post("/:studentId/reset-password", requireAuth, requireRole(ROLES.ADMIN), studentController.resetPassword);
router.delete("/:studentId", requireAuth, requireRole(ROLES.ADMIN), studentController.removeStudent);

module.exports = router;
