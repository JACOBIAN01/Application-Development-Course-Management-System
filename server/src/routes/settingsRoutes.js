const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const settingsController = require("../controllers/settingsController");

const router = express.Router();

router.get("/", requireAuth, requireRole(ROLES.ADMIN, ROLES.TEACHER), settingsController.getSettings);
// Open to all authenticated roles - students need to see their own
// project deadlines, but not the broader admin/teacher-only settings
// above (sync status, etc.).
router.get("/deadlines", requireAuth, settingsController.getDeadlines);
// Per-campus deadline table: same admin/teacher-view, admin-only-edit
// split as the broader settings above.
router.get("/campus-deadlines", requireAuth, requireRole(ROLES.ADMIN, ROLES.TEACHER), settingsController.getCampusDeadlines);
router.put("/campus-deadlines/:campusId", requireAuth, requireRole(ROLES.ADMIN), settingsController.updateCampusDeadlines);
// Same admin/teacher-view, admin-only-edit, open-to-all-read split as
// deadlines above - students need to know whether their own campus runs
// Major Project as Individual or Group.
router.get("/major-project-config", requireAuth, settingsController.getMajorProjectConfig);
router.get(
  "/major-project-config/table",
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.TEACHER),
  settingsController.getMajorProjectConfigTable
);
router.put(
  "/major-project-config/:campusId",
  requireAuth,
  requireRole(ROLES.ADMIN),
  settingsController.updateMajorProjectConfig
);
// Open to all authenticated roles - students need the rubric to
// understand their own marks breakdown; add/remove is admin-only, since
// it also restructures the Group Project MasterSheet's columns.
router.get("/major-project-rubric", requireAuth, settingsController.getMajorProjectRubric);
router.post(
  "/major-project-rubric",
  requireAuth,
  requireRole(ROLES.ADMIN),
  settingsController.addMajorProjectRubricComponent
);
router.delete(
  "/major-project-rubric/:key",
  requireAuth,
  requireRole(ROLES.ADMIN),
  settingsController.removeMajorProjectRubricComponent
);
// Capstone (ASD/ISD/DE) rubrics - same open-to-all-read, admin-only-edit
// split as major-project-rubric above. `deStack` (DE only) travels as a
// body field on POST and a `?deStack=` query param on DELETE.
router.get("/capstone-rubrics", requireAuth, settingsController.getCapstoneRubrics);
router.post(
  "/capstone-rubrics",
  requireAuth,
  requireRole(ROLES.ADMIN),
  settingsController.addCapstoneRubricComponent
);
router.delete(
  "/capstone-rubrics/:subject/:key",
  requireAuth,
  requireRole(ROLES.ADMIN),
  settingsController.removeCapstoneRubricComponent
);
// Editing the sync frequency is a write and stays admin-only; viewing
// status and triggering a sync are read/bounded-trigger, open to Teacher
// (displayed as "Instructor") too.
router.put("/", requireAuth, requireRole(ROLES.ADMIN), settingsController.updateSettings);
router.post("/sync-now", requireAuth, requireRole(ROLES.ADMIN, ROLES.TEACHER), settingsController.syncNow);
// Manual only, admin-only - no automatic polling (team-roster changes are
// infrequent/administrative, driven entirely by an admin editing the
// sheet then clicking this).
router.post("/sync-teams", requireAuth, requireRole(ROLES.ADMIN), settingsController.syncTeams);
// Manual only, admin-only - pulls whatever a teacher typed directly into
// the ASD/ISD/DE sheet tabs back into CapstoneMark, same non-blank-wins
// rule as Sync Teams.
router.post("/sync-capstone-marks", requireAuth, requireRole(ROLES.ADMIN), settingsController.syncCapstoneMarks);
// Read-only, admin+teacher - lets staff see which sheet-listed groups
// don't have a team yet and who they're waiting on, without running a
// full sync.
router.get(
  "/major-project-pending-groups",
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.TEACHER),
  settingsController.getMajorProjectPendingGroups
);

module.exports = router;
