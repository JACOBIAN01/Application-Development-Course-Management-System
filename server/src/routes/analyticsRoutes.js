const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const analyticsController = require("../controllers/analyticsController");

const router = express.Router();

router.get("/weekly", requireAuth, requireRole(ROLES.ADMIN, ROLES.TEACHER), analyticsController.getWeeklyAnalytics);
router.get(
  "/project-health",
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.TEACHER),
  analyticsController.getProjectHealth
);
router.get("/teams", requireAuth, requireRole(ROLES.ADMIN, ROLES.TEACHER), analyticsController.getTeamAnalytics);

// No role restriction - scoped to the caller's own commits/projects only.
router.get("/me", requireAuth, analyticsController.getMyActivity);

module.exports = router;
