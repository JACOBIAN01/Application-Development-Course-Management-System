const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { loadTeam, requireTeamAccess, requireTeamViewAccess } = require("../middleware/teamAccess");
const teamController = require("../controllers/teamController");
const { ROLES } = require("../constants");

const router = express.Router();

router.get("/mine", requireAuth, requireRole(ROLES.STUDENT), teamController.getMyTeam);

// Viewable by the team's own members, or by any teacher/admin (mirrors
// projectAccess.requireProjectAccess - ProjectDetailPage is viewable by
// staff for any student's project, and needs this team's data too).
router.get(
  "/:teamId",
  requireAuth,
  requireRole(ROLES.STUDENT, ROLES.TEACHER, ROLES.ADMIN),
  loadTeam,
  requireTeamViewAccess,
  teamController.getTeam
);
router.post(
  "/:teamId/repository",
  requireAuth,
  requireRole(ROLES.STUDENT),
  loadTeam,
  requireTeamAccess,
  teamController.submitRepository
);
router.post(
  "/:teamId/repository/verify",
  requireAuth,
  requireRole(ROLES.STUDENT),
  loadTeam,
  requireTeamAccess,
  teamController.verifyRepository
);
router.put(
  "/:teamId/members/me/github-username",
  requireAuth,
  requireRole(ROLES.STUDENT),
  loadTeam,
  requireTeamAccess,
  teamController.updateGithubUsername
);
router.get(
  "/:teamId/commit-breakdown",
  requireAuth,
  requireRole(ROLES.STUDENT, ROLES.TEACHER, ROLES.ADMIN),
  loadTeam,
  requireTeamViewAccess,
  teamController.getCommitBreakdown
);

// Marks entry is an evaluator action, not a team-membership one - admin
// and teacher, not the generic member-only requireTeamAccess above.
router.put(
  "/:teamId/marks",
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.TEACHER),
  loadTeam,
  teamController.updateMarks
);

// Capstone (ASD/ISD/DE) per-student marks - purely additive alongside the
// flat rubric above. GET uses the same member-or-staff view access as
// getTeam/getCommitBreakdown (the controller narrows a student's own view
// to their own record(s)); PUT has no membership check, same as
// /:teamId/marks above - evaluators aren't team members.
router.get(
  "/:teamId/capstone-marks",
  requireAuth,
  requireRole(ROLES.STUDENT, ROLES.TEACHER, ROLES.ADMIN),
  loadTeam,
  requireTeamViewAccess,
  teamController.getCapstoneMarks
);
router.put(
  "/:teamId/capstone-marks/:studentId/:subject",
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.TEACHER),
  loadTeam,
  teamController.updateCapstoneMarks
);

module.exports = router;
