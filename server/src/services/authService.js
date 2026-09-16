const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const escapeRegExp = require("../utils/escapeRegExp");
const { ROLES } = require("../constants");
const projectService = require("./projectService");
const marksPortalService = require("./marksPortalService");
const vivaService = require("./vivaService");
const teamRosterService = require("./teamRosterService");

const SALT_ROUNDS = 10;
const TOKEN_EXPIRY = "7d";

async function registerUser({ name, email, password, urn, campus, campusName, role }) {
  // urn is only absent for teacher/admin registrants (mandatory for
  // students, enforced in authController.register) - only include it in
  // the duplicate check when actually provided, otherwise `{ urn: undefined }`
  // would match every account that also has no urn set.
  const duplicateFilters = urn
    ? [{ email }, { urn: { $regex: new RegExp(`^${escapeRegExp(urn.trim())}$`, "i") } }]
    : [{ email }];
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
    campus,
    passwordHash,
    role,
  });

  // Project slots and a marks roster row only make sense for students -
  // an instructor account (role: teacher, registered via a staff email
  // domain) has neither.
  if (role === ROLES.STUDENT) {
    await projectService.ensureStudentProjects(user._id);
    await marksPortalService.ensureRosterRow({ urn: user.urn, name: user.name, email: user.email, campusName });
    await vivaService.ensureRosterRow({ urn: user.urn, name: user.name, campusName });
    await teamRosterService.trySyncTeamForUrn(user.urn);
  }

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

module.exports = { registerUser, authenticate, generateToken };
