const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");
const projectService = require("./projectService");
const marksPortalService = require("./marksPortalService");

const SALT_ROUNDS = 10;
const TOKEN_EXPIRY = "7d";

async function registerStudent({ name, email, password, urn }) {
  // urn is optional (see authController.isUrnRequired) - only include it in
  // the duplicate check when actually provided, otherwise `{ urn: undefined }`
  // would match every account that also has no urn set.
  const duplicateFilters = urn ? [{ email }, { urn }] : [{ email }];
  const existing = await User.findOne({ $or: duplicateFilters });
  if (existing) {
    throw new AppError(
      existing.email === email
        ? "An account with this email already exists."
        : "An account with this URN already exists.",
      409
    );
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await User.create({
    name,
    email,
    urn,
    passwordHash,
    role: ROLES.STUDENT,
  });

  await projectService.ensureStudentProjects(user._id);
  await marksPortalService.ensureRosterRow({ urn: user.urn, name: user.name, email: user.email });

  return user;
}

async function authenticate(email, password) {
  const user = await User.findOne({ email });
  if (!user) {
    throw new AppError("Invalid email or password.", 401);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError("Invalid email or password.", 401);
  }

  return user;
}

function generateToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: TOKEN_EXPIRY,
  });
}

// INTERIM, KNOWINGLY INSECURE: resets a password from email alone, with no
// proof the caller owns the account. Accepted as a temporary stopgap until
// a real identity-verified flow (e.g. emailed reset link) replaces it -
// see Phase 18 in docs/phases.md. Do not extend this pattern elsewhere.
async function resetPassword(email, newPassword) {
  const user = await User.findOne({ email });
  if (!user) {
    throw new AppError("No account found with that email.", 404);
  }

  user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await user.save();
}

module.exports = { registerStudent, authenticate, generateToken, resetPassword };
