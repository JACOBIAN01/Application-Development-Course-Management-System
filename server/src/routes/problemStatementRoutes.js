const express = require("express");
const requireAuth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const problemStatementController = require("../controllers/problemStatementController");
const { ROLES } = require("../constants");

const router = express.Router();

router.get("/", requireAuth, requireRole(ROLES.STUDENT), problemStatementController.listProblemStatements);

module.exports = router;
