const express = require("express");
const requireSyncSecret = require("../middleware/requireSyncSecret");
const internalController = require("../controllers/internalController");

const router = express.Router();

router.post("/sync-sweep", requireSyncSecret, internalController.syncSweep);

module.exports = router;
