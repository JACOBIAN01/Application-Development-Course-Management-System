const authService = require("../services/authService");
const AppError = require("../utils/AppError");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Only students from this institution's email domain are required to
// provide a URN (it's what matches them to viva marks in Google Sheets).
// Everyone else registers without one - urn stays optional for them.
const URN_REQUIRED_EMAIL_DOMAIN = "adypu.edu.in";

function isUrnRequired(email) {
  return email.toLowerCase().endsWith(`@${URN_REQUIRED_EMAIL_DOMAIN}`);
}

function setAuthCookie(res, token) {
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: COOKIE_MAX_AGE_MS,
  });
}

function toPublicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    urn: user.urn || null,
    role: user.role,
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
    if (isUrnRequired(email) && (!urn || !urn.trim())) {
      throw new AppError(`URN Number is required for @${URN_REQUIRED_EMAIL_DOMAIN} email addresses.`, 400);
    }
    if (!password || password.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
    }

    const user = await authService.registerStudent({
      name,
      email,
      password,
      urn: urn && urn.trim() ? urn.trim() : undefined,
    });
    const token = authService.generateToken(user);
    setAuthCookie(res, token);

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

    res.json({ user: toPublicUser(user) });
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { email, newPassword } = req.body;

    if (!email || !EMAIL_REGEX.test(email)) {
      throw new AppError("A valid email is required.", 400);
    }
    if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
    }

    await authService.resetPassword(email, newPassword);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

function logout(req, res) {
  res.clearCookie("token");
  res.status(204).send();
}

function me(req, res) {
  res.json({ user: toPublicUser(req.user) });
}

module.exports = { register, login, logout, me, resetPassword };
