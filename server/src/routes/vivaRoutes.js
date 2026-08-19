const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const vivaController = require("../controllers/vivaController");

const router = express.Router();

router.get("/me", requireAuth, requireRole(ROLES.STUDENT), vivaController.getMyVivaMarks);

module.exports = router;
