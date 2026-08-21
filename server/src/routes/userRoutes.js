const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const userController = require("../controllers/userController");

const router = express.Router();

// Admin only - lists every account regardless of role, unlike
// GET /api/students which is student-only and also open to teachers.
router.get("/", requireAuth, requireRole(ROLES.ADMIN), userController.listUsers);

module.exports = router;
