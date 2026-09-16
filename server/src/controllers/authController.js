const authService = require("../services/authService");
const campusService = require("../services/campusService");
const marksPortalService = require("../services/marksPortalService");
const vivaService = require("../services/vivaService");
const teamRosterService = require("../services/teamRosterService");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const escapeRegExp = require("../utils/escapeRegExp");
const { ROLES } = require("../constants");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Registrants from this domain are course staff (evaluators), not
// students - they get the existing read-only "teacher" role (displayed
// as "Instructor" in the UI), expanded with Analytics/Sync Now access.
// This is only ever consulted at registration - see authController.updateEmail
// for why an email edit must never re-trigger this and change someone's role.
const INSTRUCTOR_EMAIL_DOMAIN = "newtonschool.co";

function isInstructorEmail(email) {
  return email.toLowerCase().endsWith(`@${INSTRUCTOR_EMAIL_DOMAIN}`);
}

// In production the frontend (Vercel) and backend (Render) are on different
// origins, so the cookie must be sameSite:"none" + secure to be sent at all.
// In development the Vite dev server proxies /api same-origin, where
// sameSite:"lax" works and secure would require https on localhost.
function authCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: isProduction ? "none" : "lax",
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
  };
}

async function register(req, res, next) {
  try {
    const { name, email, password, urn } = req.body;

    if (!name || !name.trim()) {
      throw new AppError("Name is required.", 400);
    }
    if (!email || !EMAIL_REGEX.test(email)) {
      throw new AppError("A valid email is required.", 400);
    }

    const role = isInstructorEmail(email) ? ROLES.TEACHER : ROLES.STUDENT;

    // Campus is a student-only concern - an instructor account needs
    // none. URN is mandatory for every student account (it's what
    // matches them to viva marks/marks portal rows in Google Sheets) -
    // only instructor accounts skip it entirely.
    if (role === ROLES.STUDENT && (!urn || !urn.trim())) {
      throw new AppError("A URN Number is required.", 400);
    }
    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
    }

    // Registration is never rejected for an unmatched email domain - a
    // student whose email doesn't match any active campus simply
    // registers with no campus assigned, the same as teacher/admin
    // accounts. Campus is a routing convenience (which problem statement
    // pool a student draws from), not a registration gate.
    const campus = role === ROLES.STUDENT ? await campusService.findActiveCampusByEmail(email) : null;

    const user = await authService.registerUser({
      name,
      email,
      password,
      urn: role === ROLES.STUDENT && urn && urn.trim() ? urn.trim() : undefined,
      campus: campus ? campus._id : null,
      campusName: campus?.name || null,
      role,
    });
    const token = authService.generateToken(user);
    setAuthCookie(res, token);

    await user.populate("campus", "name");
    res.status(201).json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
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
// deliberately never re-evaluates role: role is decided once, at
// registration (see isInstructorEmail above). If this also re-ran that
// check, a student could rename their own email to an instructor domain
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

module.exports = { register, login, logout, me, updateEmail, updateUrn };
