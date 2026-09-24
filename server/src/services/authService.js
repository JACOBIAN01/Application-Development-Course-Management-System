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
const campusService = require("./campusService");

const SALT_ROUNDS = 10;
const TOKEN_EXPIRY = "7d";

// `password` is optional - absent for a Google Sign-In-created account
// (see authService.findOrCreateFromGoogle), which authenticates via
// Google only and has no passwordHash to compare against.
async function registerUser({ name, email, password, urn, campus, campusName, role, googleId }) {
  // urn is always absent here now - the only caller is
  // findOrCreateFromGoogle, and Google Sign-In collects no URN (a student
  // adds theirs afterward via Profile/updateUrn). Still guarded rather
  // than assumed, so a duplicate URN can never silently match every
  // no-urn account via `{ urn: undefined }`.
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

  const passwordHash = password ? await bcrypt.hash(password, SALT_ROUNDS) : null;

  const user = await User.create({
    name,
    email,
    urn,
    campus,
    passwordHash,
    role,
    // Left undefined (not null) when absent, so Mongoose omits the field
    // entirely and the sparse unique index on googleId only ever compares
    // documents that actually have one set - see the field comment in
    // models/User.js.
    googleId: googleId || undefined,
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

  if (!user.passwordHash) {
    throw new AppError("This account signs in with Google. Use 'Sign in with Google' instead.", 400);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError("Invalid email or password.", 401);
  }

  return user;
}

// Domain match is only trustworthy here because the caller (authController.
// googleSignIn) only reaches this after googleAuthService.verifyGoogleToken
// has confirmed Google itself verified the email - the password
// registration endpoint that used to grant this role from a self-typed,
// unverified email no longer exists at all.
const INSTRUCTOR_EMAIL_DOMAIN = "newtonschool.co";

function isVerifiedInstructorEmail(email, hostedDomain) {
  const matchesDomain = email.toLowerCase().endsWith(`@${INSTRUCTOR_EMAIL_DOMAIN}`);
  // hd is only present for Google Workspace accounts - when present, it
  // must also match (belt-and-suspenders); when absent, the verified
  // email domain match alone is trusted, since Google already confirmed
  // ownership of that exact address.
  return matchesDomain && (!hostedDomain || hostedDomain === INSTRUCTOR_EMAIL_DOMAIN);
}

// Finds the existing account for a Google Sign-In, links Google to an
// existing password-based account by email if one exists but has no
// googleId yet, or creates a brand-new account - never a duplicate.
async function findOrCreateFromGoogle({ email, name, googleId, hostedDomain }) {
  const existing = await User.findOne({ $or: [{ googleId }, { email }] });

  if (existing) {
    if (!existing.googleId) {
      existing.googleId = googleId;
      await existing.save();
    }
    return existing;
  }

  const role = isVerifiedInstructorEmail(email, hostedDomain) ? ROLES.TEACHER : ROLES.STUDENT;
  const campus = role === ROLES.STUDENT ? await campusService.findActiveCampusByEmail(email) : null;

  // No urn: Google Sign-In collects no URN (there is no other way to
  // register anymore). A student created this way sees the existing
  // missing-URN banner/lock
  // (AppHeader.jsx, ProjectCard.jsx's problemStatementLocked) prompting
  // them to add one via Profile afterward - no separate flow needed.
  return registerUser({
    name,
    email,
    urn: undefined,
    campus: campus ? campus._id : null,
    campusName: campus?.name || null,
    role,
    googleId,
  });
}

function generateToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: TOKEN_EXPIRY,
  });
}

module.exports = { registerUser, authenticate, generateToken, findOrCreateFromGoogle };
