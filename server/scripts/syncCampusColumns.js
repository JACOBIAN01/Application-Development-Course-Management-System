// Safe to re-run: adds a "<Campus> Email" header to the Problem Statements
// sheet for every active campus, then backfills each campus column from the
// selections already stored in MongoDB (MongoDB stays authoritative; the
// sheet is only a mirror). Rows held by a campus but not marked "Chosen" are
// repaired to Chosen. Shared statements are skipped.
//
//   node scripts/syncCampusColumns.js --dry-run
//   node scripts/syncCampusColumns.js
require("dotenv").config();

const connectDB = require("../src/config/db");
const mongoose = require("mongoose");
const Campus = require("../src/models/Campus");
const Project = require("../src/models/Project");
const problemStatementService = require("../src/services/problemStatementService");

async function run() {
  const dryRun = process.argv.includes("--dry-run");
  await connectDB();

  const campuses = await Campus.find({ isActive: true });
  const sheetRows = new Map((await problemStatementService.readAll()).map((ps) => [ps.sheetId, ps]));
  const holders = new Map(); // sheetId -> one holder's email, for the D:E repair below

  for (const campus of campuses) {
    if (dryRun) {
      console.log(`Would ensure column "${campus.name} Email".`);
    } else {
      await problemStatementService.ensureCampusColumn(campus.name);
    }

    const projects = await Project.find({
      "problemStatement.sheetId": { $type: "string" },
      "problemStatement.shared": false,
      "problemStatement.campus": campus._id,
    })
      .populate("problemStatement.selectedBy", "email")
      .populate("student", "email");

    const existing = await problemStatementService.readCampusEmails(campus.name);
    let written = 0;
    for (const project of projects) {
      // Older records have no selectedBy; the project's owner is the selector.
      const email = project.problemStatement.selectedBy?.email || project.student?.email;
      const rowNumber = sheetRows.get(project.problemStatement.sheetId)?.rowNumber;
      if (!email || !rowNumber) continue;
      if (!holders.has(project.problemStatement.sheetId)) {
        holders.set(project.problemStatement.sheetId, email);
      }
      if (existing.get(rowNumber) === email.toLowerCase()) continue; // already in sync
      written += 1;
      if (!dryRun) {
        await problemStatementService.writeCampusCell(campus.name, rowNumber, email);
      }
    }
    console.log(`${campus.name}: ${dryRun ? "would write" : "wrote"} ${written} selection(s).`);
  }

  // A release used to reset D:E even while another campus still held the row.
  let repaired = 0;
  for (const [sheetId, email] of holders) {
    const row = sheetRows.get(sheetId);
    if (row.status === "Chosen" || row.status === problemStatementService.SHARED) continue;
    repaired += 1;
    console.log(`${sheetId} (row ${row.rowNumber}): status "${row.status}" -> Chosen, ${email}`);
    if (!dryRun) {
      await problemStatementService.markChosen(row, email);
    }
  }
  console.log(`${dryRun ? "Would repair" : "Repaired"} ${repaired} status cell(s).`);

  await mongoose.disconnect();
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
