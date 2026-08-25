const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Project = require("../models/Project");
const Commit = require("../models/Commit");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");
const problemStatementService = require("./problemStatementService");
const marksPortalService = require("./marksPortalService");
const vivaService = require("./vivaService");
const campusService = require("./campusService");

const SALT_ROUNDS = 10;
const GENERATED_PASSWORD_LENGTH = 12;

// Admin-only cleanup (Phase 25): hard-deletes a student account and
// everything under it. No soft-delete/undo - deliberately, since the
// stated use case is removing test signups, not archiving real
// students. MongoDB deletions (the authoritative removal) happen first,
// unconditionally; Sheets cleanup afterward is best-effort and never
// blocks the deletion itself, matching this app's existing
// sheets-are-a-mirror-not-a-source-of-truth convention.
async function removeStudent(studentId) {
  const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT });
  if (!student) {
    throw new AppError("Student not found.", 404);
  }

  const projects = await Project.find({ student: studentId });
  const projectIds = projects.map((project) => project._id);
  const claimedSheetIds = projects.map((project) => project.problemStatement?.sheetId).filter(Boolean);

  await Commit.deleteMany({ project: { $in: projectIds } });
  await Project.deleteMany({ student: studentId });
  await User.deleteOne({ _id: studentId });

  console.log(`Admin removed student ${studentId} (${student.email}): deleted ${projectIds.length} project(s).`);

  for (const sheetId of claimedSheetIds) {
    await problemStatementService.releaseChosen(sheetId);
  }
  if (student.urn) {
    const campusName = await campusService.getCampusNameById(student.campus);
    await marksPortalService.clearRosterRow(student.urn, campusName);
    await vivaService.clearRosterRow(student.urn, campusName);
  }
}

// Admin-initiated password reset (Phase 26 — replaces the emailed-link
// approach, which required a verified custom domain in Resend that isn't
// available here). Either generates a random password or uses the one the
// admin typed in (validated by the controller), hashes it, overwrites the
// student's passwordHash, and returns the plaintext once so the admin can
// relay it to the student directly (chat, in person, etc.). Never stored
// or logged in plaintext.
async function resetStudentPassword(studentId, customPassword) {
  const student = await User.findOne({ _id: studentId, role: ROLES.STUDENT });
  if (!student) {
    throw new AppError("Student not found.", 404);
  }

  const newPassword =
    customPassword || crypto.randomBytes(GENERATED_PASSWORD_LENGTH).toString("base64url").slice(0, GENERATED_PASSWORD_LENGTH);
  student.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await student.save();

  console.log(`Admin reset password for student ${studentId} (${student.email}).`);

  return newPassword;
}

module.exports = { removeStudent, resetStudentPassword };
