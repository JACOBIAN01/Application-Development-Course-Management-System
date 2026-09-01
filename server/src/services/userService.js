const User = require("../models/User");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");
const { generateRandomPassword, hashPassword } = require("../utils/password");

const RESETTABLE_ROLES = [ROLES.ADMIN, ROLES.TEACHER];

// Lets an admin reset another admin's or teacher's password - never their
// own (blocked below) and never a student's (students use the dedicated
// studentService.resetStudentPassword flow instead). Re-scopes the lookup
// to role: {admin, teacher} server-side, exactly like studentService's
// role: ROLES.STUDENT scoping, so a client can never target a student
// through this endpoint no matter what id is passed.
async function resetUserPassword(actingAdmin, targetUserId, customPassword) {
  if (targetUserId === actingAdmin._id.toString()) {
    throw new AppError("You cannot reset your own password from here.", 400);
  }

  const targetUser = await User.findOne({ _id: targetUserId, role: { $in: RESETTABLE_ROLES } });
  if (!targetUser) {
    throw new AppError("User not found.", 404);
  }

  const newPassword = customPassword || generateRandomPassword();
  targetUser.passwordHash = await hashPassword(newPassword);
  await targetUser.save();

  console.log(`Admin ${actingAdmin._id} reset password for ${targetUser.role} ${targetUserId} (${targetUser.email}).`);

  return newPassword;
}

module.exports = { resetUserPassword };
