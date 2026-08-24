// One-time backfill: adds a roster row (Marks Portal sheet + Viva Marks
// sheet) for every existing student who has a URN but is missing one -
// covers students who registered before vivaService.ensureRosterRow
// existed, or while the Marks Portal write path wasn't working. Students
// only, and only those with a URN (both sheets are keyed by URN). Safe to
// re-run: ensureRosterRow on both sheets already no-ops if a row exists.
require("dotenv").config();

const connectDB = require("../src/config/db");
const mongoose = require("mongoose");
const User = require("../src/models/User");
const marksPortalService = require("../src/services/marksPortalService");
const vivaService = require("../src/services/vivaService");
const { ROLES } = require("../src/constants");

async function run() {
  await connectDB();

  const students = await User.find({ role: ROLES.STUDENT, urn: { $exists: true, $ne: null } });
  console.log(`Found ${students.length} student(s) with a URN.`);

  // googleSheetsClient now paces every Sheets call itself (rate-limited
  // queue + retry), so no manual delay is needed here anymore - a tight
  // loop over dozens of students used to exceed Google's per-minute quota
  // (observed on this script's first run) before that existed.
  let processed = 0;
  for (const student of students) {
    await marksPortalService.ensureRosterRow({ urn: student.urn, name: student.name, email: student.email });
    await vivaService.ensureRosterRow({ urn: student.urn, name: student.name });
    processed++;
  }

  console.log(`Processed ${processed} student(s) against both sheets.`);
  await mongoose.disconnect();
  console.log("Done.");
}

run().catch((error) => {
  console.error("Backfill failed:", error);
  process.exit(1);
});
