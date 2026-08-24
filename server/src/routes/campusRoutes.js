const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const campusController = require("../controllers/campusController");

const router = express.Router();

router.get("/", requireAuth, requireRole(ROLES.ADMIN), campusController.listCampuses);
router.post("/", requireAuth, requireRole(ROLES.ADMIN), campusController.createCampus);
router.put("/:id", requireAuth, requireRole(ROLES.ADMIN), campusController.updateCampus);
router.post("/:id/deactivate", requireAuth, requireRole(ROLES.ADMIN), campusController.deactivateCampus);
router.post("/:id/activate", requireAuth, requireRole(ROLES.ADMIN), campusController.activateCampus);

module.exports = router;
