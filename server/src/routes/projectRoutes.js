const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { loadProject, requireProjectAccess, requireProjectOwner } = require("../middleware/projectAccess");
const projectController = require("../controllers/projectController");
const { ROLES } = require("../constants");

const router = express.Router();

router.get("/", requireAuth, requireRole(ROLES.STUDENT), projectController.listMyProjects);
router.get("/:projectId", requireAuth, loadProject, requireProjectAccess, projectController.getProject);
router.post(
  "/:projectId/problem-statement",
  requireAuth,
  loadProject,
  requireProjectOwner,
  projectController.selectProblemStatement
);

module.exports = router;
