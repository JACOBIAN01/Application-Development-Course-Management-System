const User = require("../models/User");

function toPublicUser(user) {
  return { id: user._id, name: user.name, email: user.email, urn: user.urn || null, role: user.role };
}

async function listUsers(req, res, next) {
  try {
    const users = await User.find({}).sort({ role: 1, name: 1 });
    res.json({ users: users.map(toPublicUser) });
  } catch (error) {
    next(error);
  }
}

module.exports = { listUsers };
