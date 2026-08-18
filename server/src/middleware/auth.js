const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.token;
    if (!token) {
      throw new AppError("Authentication required.", 401);
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      throw new AppError("Invalid or expired session.", 401);
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError("Authentication required.", 401);
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireAuth;
