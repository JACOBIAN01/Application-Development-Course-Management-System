const { ROLES } = require("../constants");

function isStaff(user) {
  return user.role === ROLES.TEACHER || user.role === ROLES.ADMIN;
}

module.exports = isStaff;
