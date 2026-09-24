const express = require("express");
const authController = require("../controllers/authController");
const requireAuth = require("../middleware/auth");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/google", authController.googleSignIn);
router.post("/logout", authController.logout);
router.get("/me", requireAuth, authController.me);
router.put("/email", requireAuth, authController.updateEmail);
router.put("/urn", requireAuth, authController.updateUrn);

module.exports = router;
