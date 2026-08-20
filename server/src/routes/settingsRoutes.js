const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const settingsController = require("../controllers/settingsController");

const router = express.Router();

router.get("/", requireAuth, requireRole(ROLES.ADMIN), settingsController.getSettings);
router.put("/", requireAuth, requireRole(ROLES.ADMIN), settingsController.updateSettings);
router.post("/sync-now", requireAuth, requireRole(ROLES.ADMIN), settingsController.syncNow);

module.exports = router;
