const User = require("../models/User");
const Project = require("../models/Project");
const Commit = require("../models/Commit");
const Team = require("../models/Team");
const AppError = require("../utils/AppError");
const { ROLES, TEAM_STATUSES } = require("../constants");
const { generateRandomPassword, hashPassword } = require("../utils/password");
const problemStatementService = require("./problemStatementService");
const marksPortalService = require("./marksPortalService");
const vivaService = require("./vivaService");
const campusService = require("./campusService");
const teamService = require("./teamService");
const vivaSlotService = require("./vivaSlotService");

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

  // A teamed Major Project's real repository/commits may live on a
  // *different* member's Project doc (see teamService) - dissolve first
  // so that data is migrated to a remaining teammate before anything is
  // deleted, rather than being wiped out as a side effect of removing
  // this student.
  const activeTeam = await Team.findOne({ "members.student": studentId, status: TEAM_STATUSES.ACTIVE });
  if (activeTeam) {
    await teamService.dissolveTeam(activeTeam, { removedStudentId: studentId, reason: "student-removed" });
  }

  const projects = await Project.find({ student: studentId });
  const projectIds = projects.map((project) => project._id);
  const claimedSelections = projects
    .filter((project) => project.problemStatement?.sheetId && !project.problemStatement.shared)
    .map((project) => ({ sheetId: project.problemStatement.sheetId, campusId: project.problemStatement.campus }));

  await Commit.deleteMany({ project: { $in: projectIds } });
  await Project.deleteMany({ student: studentId });
  // Frees their viva seat so it doesn't stay blocked by a deleted account.
  await vivaSlotService.removeAllForStudent(studentId);
  await User.deleteOne({ _id: studentId });

  console.log(`Admin removed student ${studentId} (${student.email}): deleted ${projectIds.length} project(s).`);

  for (const { sheetId, campusId } of claimedSelections) {
    await problemStatementService.releaseChosen(sheetId, await campusService.getCampusNameById(campusId));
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

  const newPassword = customPassword || generateRandomPassword();
  student.passwordHash = await hashPassword(newPassword);
  await student.save();

  console.log(`Admin reset password for student ${studentId} (${student.email}).`);

  return newPassword;
}

module.exports = { removeStudent, resetStudentPassword };
