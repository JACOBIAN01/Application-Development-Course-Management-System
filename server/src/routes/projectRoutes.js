const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { loadProject, requireProjectAccess, requireProjectOwner } = require("../middleware/projectAccess");
const projectController = require("../controllers/projectController");
const timelineController = require("../controllers/timelineController");
const { ROLES } = require("../constants");

const router = express.Router();

router.get("/", requireAuth, requireRole(ROLES.STUDENT), projectController.listMyProjects);
router.get("/:projectId", requireAuth, loadProject, requireProjectAccess, projectController.getProject);
router.get(
  "/:projectId/timeline",
  requireAuth,
  loadProject,
  requireProjectAccess,
  timelineController.getProjectTimeline
);
router.post(
  "/:projectId/problem-statement",
  requireAuth,
  loadProject,
  requireProjectOwner,
  projectController.selectProblemStatement
);
router.post(
  "/:projectId/repository",
  requireAuth,
  loadProject,
  requireProjectOwner,
  projectController.submitRepository
);

module.exports = router;
