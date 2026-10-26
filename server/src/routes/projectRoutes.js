const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { loadProject, requireProjectAccess, requireProjectOwner } = require("../middleware/projectAccess");
const { uploadExecutable, handleUploadErrors } = require("../middleware/uploadExecutable");
const projectController = require("../controllers/projectController");
const timelineController = require("../controllers/timelineController");
const commitController = require("../controllers/commitController");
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
router.get(
  "/:projectId/commits/:sha",
  requireAuth,
  loadProject,
  requireProjectAccess,
  commitController.getCommitDetail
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
router.post(
  "/:projectId/ai-chat-history-link",
  requireAuth,
  loadProject,
  requireProjectOwner,
  projectController.submitAiChatHistoryLink
);
router.post(
  "/:projectId/build-link",
  requireAuth,
  loadProject,
  requireProjectOwner,
  projectController.submitBuildLink
);
router.post(
  "/:projectId/submission-link",
  requireAuth,
  loadProject,
  requireProjectOwner,
  projectController.submitSubmissionLink
);
router.post(
  "/:projectId/repository/verify",
  requireAuth,
  loadProject,
  requireProjectOwner,
  projectController.verifyRepository
);
router.post(
  "/:projectId/executable",
  requireAuth,
  loadProject,
  requireProjectOwner,
  uploadExecutable.single("file"),
  handleUploadErrors,
  projectController.submitExecutable
);
router.get(
  "/:projectId/executable",
  requireAuth,
  loadProject,
  requireProjectAccess,
  projectController.downloadExecutable
);

module.exports = router;
