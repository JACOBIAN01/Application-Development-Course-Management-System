const authService = require("../services/authService");
const googleAuthService = require("../services/googleAuthService");
const campusService = require("../services/campusService");
const marksPortalService = require("../services/marksPortalService");
const vivaService = require("../services/vivaService");
const vivaSlotService = require("../services/vivaSlotService");
const teamRosterService = require("../services/teamRosterService");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const escapeRegExp = require("../utils/escapeRegExp");
const { ROLES } = require("../constants");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// The frontend always calls a relative /api path, proxied same-origin to
// this backend - the Vite dev server does it locally, client/vercel.json
// does it in production (see its comment for why: a genuinely cross-site
// cookie gets blocked by Safari/Chrome/private browsing). So the cookie
// is first-party everywhere and sameSite:"lax" is always correct; only
// `secure` still needs to vary, since dev is plain HTTP.
function authCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
  };
}

function setAuthCookie(res, token) {
  res.cookie("token", token, { ...authCookieOptions(), maxAge: COOKIE_MAX_AGE_MS });
}

function toPublicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    urn: user.urn || null,
    role: user.role,
    campus: user.campus?.name || null,
    // Staff only: their own viva Meet room (see vivaSlotService).
    ...(user.role !== ROLES.STUDENT && { vivaMeetLink: user.vivaMeetLink || null }),
  };
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      throw new AppError("Email and password are required.", 400);
    }

    const user = await authService.authenticate(email, password);
    const token = authService.generateToken(user);
    setAuthCookie(res, token);

    await user.populate("campus", "name");
    res.json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
}

async function googleSignIn(req, res, next) {
  try {
    const { credential } = req.body;
    const googleProfile = await googleAuthService.verifyGoogleToken(credential);
    const user = await authService.findOrCreateFromGoogle(googleProfile);

    const token = authService.generateToken(user);
    setAuthCookie(res, token);

    await user.populate("campus", "name");
    res.json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
}

function logout(req, res) {
  res.clearCookie("token", authCookieOptions());
  res.status(204).send();
}

// req.user (set by the auth middleware) intentionally keeps campus as a
// raw ObjectId, since business logic elsewhere (e.g. problem statement
// selection) compares/stores it directly. A separate populated fetch here
// keeps that untouched while still surfacing the campus name for display.
async function me(req, res, next) {
  try {
    const user = await User.findById(req.user._id).populate("campus", "name");
    res.json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
}

// Lets a logged-in user correct their own email - most relevantly a
// student who registered with a personal address and has no campus as a
// result. Re-derives campus for students since it's domain-driven, but
// deliberately never touches role: role is decided once, at registration
// (Google Sign-In only - see authService.findOrCreateFromGoogle - is the
// only way to create a Teacher, since Google verifies the email; legacy
// password accounts predate that and are always Student/Teacher/Admin as
// already set). If this endpoint could also change role, a student could
// rename their own email to an instructor domain
// and silently self-promote - a privilege escalation bug.
//
// A student's Marks Portal / Viva Marks roster row lives in whichever
// campus's sheet matches their email - so a campus change here must move
// that row (moveRosterRow, which preserves any marks already entered),
// and even an email correction that doesn't change campus still needs the
// EMAIL cell in the existing row refreshed (updateEmailForUrn). Both are
// best-effort and never throw, matching every other Sheets write in this
// app - a Sheets failure must never block the student's actual email
// change.
async function updateEmail(req, res, next) {
  try {
    const { email } = req.body;
    if (!email || !EMAIL_REGEX.test(email)) {
      throw new AppError("A valid email is required.", 400);
    }
    const normalized = email.toLowerCase().trim();

    const existing = await User.findOne({ email: normalized, _id: { $ne: req.user._id } });
    if (existing) {
      throw new AppError("An account with this email already exists.", 409);
    }

    const previousCampusName =
      req.user.role === ROLES.STUDENT ? await campusService.getCampusNameById(req.user.campus) : null;

    req.user.email = normalized;
    let campusChanged = false;
    if (req.user.role === ROLES.STUDENT) {
      const campus = await campusService.findActiveCampusByEmail(normalized);
      const nextCampusId = campus ? campus._id : null;
      campusChanged = String(req.user.campus || "") !== String(nextCampusId || "");
      req.user.campus = nextCampusId;
    }
    await req.user.save();
    await req.user.populate("campus", "name");

    if (req.user.role === ROLES.STUDENT && req.user.urn) {
      const newCampusName = req.user.campus?.name || null;
      if (campusChanged) {
        await vivaSlotService.cancelForCampusChange(req.user._id);
        await marksPortalService.moveRosterRow({
          urn: req.user.urn,
          name: req.user.name,
          email: normalized,
          fromCampusName: previousCampusName,
          toCampusName: newCampusName,
        });
        await vivaService.moveRosterRow({
          urn: req.user.urn,
          name: req.user.name,
          fromCampusName: previousCampusName,
          toCampusName: newCampusName,
        });
      } else if (newCampusName) {
        await marksPortalService.updateEmailForUrn(req.user.urn, normalized, newCampusName);
      }
    }

    res.json({ user: toPublicUser(req.user) });
  } catch (error) {
    next(error);
  }
}

// Lets a student self-report a missing or incorrect URN - most relevantly
// a student who registered before URN was mandatory (see docs/phases.md
// Phase 20) and has never had one. Mirrors updateEmail's shape: manual
// duplicate check for a clean error message (the schema's sparse unique
// index is the real concurrency guarantee), then a best-effort roster-row
// creation so a student adding their URN for the first time gets matched
// into the Marks Portal / Viva Marks sheets without waiting on the next
// unrelated write that happens to touch those sheets.
async function updateUrn(req, res, next) {
  try {
    if (req.user.role !== ROLES.STUDENT) {
      throw new AppError("Only student accounts have a URN.", 400);
    }

    const { urn } = req.body;
    if (!urn || !urn.trim()) {
      throw new AppError("A URN Number is required.", 400);
    }
    const normalized = urn.trim();

    // Viva marks are keyed by URN in the sheet, so changing it mid-viva
    // would detach the student from their mark.
    if (req.user.urn && normalized.toUpperCase() !== req.user.urn && (await vivaSlotService.isEligible(req.user._id))) {
      throw new AppError("Your URN can't be changed while you're on the viva list. Please contact an administrator.", 409);
    }

    const existing = await User.findOne({
      urn: { $regex: new RegExp(`^${escapeRegExp(normalized)}$`, "i") },
      _id: { $ne: req.user._id },
    });
    if (existing) {
      throw new AppError("An account with this URN already exists.", 409);
    }

    req.user.urn = normalized;
    await req.user.save();
    await req.user.populate("campus", "name");

    const campusName = req.user.campus?.name || null;
    await marksPortalService.ensureRosterRow({
      urn: normalized,
      name: req.user.name,
      email: req.user.email,
      campusName,
    });
    await vivaService.ensureRosterRow({ urn: normalized, name: req.user.name, campusName });
    await teamRosterService.trySyncTeamForUrn(normalized);

    res.json({ user: toPublicUser(req.user) });
  } catch (error) {
    next(error);
  }
}

module.exports = { login, googleSignIn, logout, me, updateEmail, updateUrn };
