const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.token;
    if (!token) {
      console.warn("Auth failed: no token cookie present");
      throw new AppError("Authentication required.", 401);
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      console.warn("Auth failed: invalid or expired token");
      throw new AppError("Invalid or expired session.", 401);
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      console.warn("Auth failed: token subject has no matching user");
      throw new AppError("Authentication required.", 401);
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireAuth;
