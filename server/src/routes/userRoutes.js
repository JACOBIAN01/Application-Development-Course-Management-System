const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { ROLES } = require("../constants");
const userController = require("../controllers/userController");

const router = express.Router();

// Admin only - lists every account regardless of role, unlike
// GET /api/students which is student-only and also open to teachers.
router.get("/", requireAuth, requireRole(ROLES.ADMIN), userController.listUsers);

// Admin only - resets an admin's or teacher's password (never the acting
// admin's own, never a student's - see userService.resetUserPassword).
router.post("/:userId/reset-password", requireAuth, requireRole(ROLES.ADMIN), userController.resetPassword);

module.exports = router;
