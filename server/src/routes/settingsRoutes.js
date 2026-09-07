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
// Editing the sync frequency is a write and stays admin-only; viewing
// status and triggering a sync are read/bounded-trigger, open to Teacher
// (displayed as "Instructor") too.
router.put("/", requireAuth, requireRole(ROLES.ADMIN), settingsController.updateSettings);
router.post("/sync-now", requireAuth, requireRole(ROLES.ADMIN, ROLES.TEACHER), settingsController.syncNow);

module.exports = router;
