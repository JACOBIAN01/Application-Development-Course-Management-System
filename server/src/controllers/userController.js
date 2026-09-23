const mongoose = require("mongoose");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const userService = require("../services/userService");

const MIN_PASSWORD_LENGTH = 8;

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

async function listUsers(req, res, next) {
  try {
    const users = await User.find({}).sort({ role: 1, name: 1 }).populate("campus", "name");
    res.json({ users: users.map(toPublicUser) });
  } catch (error) {
    next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { userId } = req.params;
    const { newPassword } = req.body;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new AppError("User not found.", 404);
    }
    if (newPassword && newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
    }

    const password = await userService.resetUserPassword(req.user, userId, newPassword || undefined);
    res.json({ password });
  } catch (error) {
    next(error);
  }
}

async function removeUser(req, res, next) {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new AppError("Instructor not found.", 404);
    }

    await userService.removeTeacher(req.user, userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = { listUsers, resetPassword, removeUser };
