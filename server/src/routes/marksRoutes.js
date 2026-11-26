const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const marksController = require("../controllers/marksController");

const router = express.Router();

router.get("/me", requireAuth, requireRole(ROLES.STUDENT), marksController.getMyMarks);
router.get("/me/major-project", requireAuth, requireRole(ROLES.STUDENT), marksController.getMyMajorProjectMarks);
router.get("/me/project-breakdowns", requireAuth, requireRole(ROLES.STUDENT), marksController.getMyProjectBreakdowns);

module.exports = router;
