// Safe to re-run: adds a "<Campus> Email" header to the Problem Statements
// sheet for every active campus, then backfills each campus column from the
// selections already stored in MongoDB (MongoDB stays authoritative; the
// sheet is only a mirror). Shared statements are skipped.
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
  const rows = new Map((await problemStatementService.readAll()).map((ps) => [ps.sheetId, ps.rowNumber]));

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
    }).populate("problemStatement.selectedBy", "email");

    let written = 0;
    for (const project of projects) {
      const email = project.problemStatement.selectedBy?.email;
      const rowNumber = rows.get(project.problemStatement.sheetId);
      if (!email || !rowNumber) continue;
      written += 1;
      if (!dryRun) {
        await problemStatementService.writeCampusCell(campus.name, rowNumber, email);
      }
    }
    console.log(`${campus.name}: ${dryRun ? "would write" : "wrote"} ${written} selection(s).`);
  }

  await mongoose.disconnect();
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
