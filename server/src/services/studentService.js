const User = require("../models/User");
const Project = require("../models/Project");
const Commit = require("../models/Commit");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants");
const problemStatementService = require("./problemStatementService");
const marksPortalService = require("./marksPortalService");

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
    await marksPortalService.clearRosterRow(student.urn);
  }
}

module.exports = { removeStudent };
