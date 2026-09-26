// One-time (re-runnable) migration: populates the per-campus Marks Portal
// and Viva Marks sheets from MongoDB, the authoritative source for roster
// identity and already-submitted repo links (marks/viva scores are never
// stored in MongoDB - they only ever exist in the sheet itself, entered
// directly by faculty). Students only, and only those with a URN (both
// sheets are keyed by URN) and an active campus (students with no matching
// campus are never uploaded to any sheet, per product decision). Safe to
// re-run: ensureRosterRow/updateRepositoryLink on both sheets already
// no-op or overwrite idempotently.
require("dotenv").config();

const connectDB = require("../../src/config/db");
const mongoose = require("mongoose");
const User = require("../../src/models/User");
const Project = require("../../src/models/Project");
const marksPortalService = require("../../src/services/marksPortalService");
const vivaService = require("../../src/services/vivaService");
const campusService = require("../../src/services/campusService");
const { ROLES } = require("../../src/constants");

async function run() {
  await connectDB();

  const students = await User.find({ role: ROLES.STUDENT, urn: { $exists: true, $ne: null } });
  console.log(`Found ${students.length} student(s) with a URN.`);

  let processed = 0;
  let skippedNoCampus = 0;

  // googleSheetsClient paces every Sheets call itself (rate-limited queue +
  // retry), so no manual delay is needed here - a tight loop over dozens of
  // students used to exceed Google's per-minute quota before that existed.
  for (const student of students) {
    const campusName = await campusService.getCampusNameById(student.campus);
    if (!campusName) {
      skippedNoCampus++;
      continue;
    }

    await marksPortalService.ensureRosterRow({
      urn: student.urn,
      name: student.name,
      email: student.email,
      campusName,
    });
    await vivaService.ensureRosterRow({ urn: student.urn, name: student.name, campusName });

    const projects = await Project.find({ student: student._id, "repository.url": { $ne: null } });
    for (const project of projects) {
      await marksPortalService.updateRepositoryLink({
        urn: student.urn,
        name: student.name,
        email: student.email,
        projectType: project.type,
        repoUrl: project.repository.url,
        campusName,
      });
    }

    processed++;
  }

  console.log(`Processed ${processed} student(s) against their campus's sheets, skipped ${skippedNoCampus} with no campus.`);
  await mongoose.disconnect();
  console.log("Done.");
}

run().catch((error) => {
  console.error("Backfill failed:", error);
  process.exit(1);
});
