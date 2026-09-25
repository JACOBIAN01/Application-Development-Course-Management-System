// One-time repair: writes the header row for the 3 capstone sheet tabs
// (ASD/ISD/DE) in the Group Project MasterSheet, from whatever rubric
// criteria are currently configured in Settings.
//
// Column layout matches capstoneSheetService.js's current design: Group
// Name, Member Name, GitHub Profile, Project Repo, then the subject's
// rubric criteria, then Final Marks, then Remarks (DE additionally has a
// DB Stack column before its 3 sub-rubric blocks, each with its own
// Subtotal). NOT app-authoritative for row 1 in general - the app only
// ever writes a single new header cell when a rubric criterion is added
// via insertRubricColumn; this script is for populating the header row in
// one shot for criteria that already existed before their tab did. Does
// not touch any student data rows. Safe to re-run - it always overwrites
// row 1 with the current rubric config, nothing else.
//
// Run manually, after creating the 3 ASD/ISD/DE tabs:
//   node scripts/backfillCapstoneSheetHeaders.js
require("dotenv").config();

const connectDB = require("../src/config/db");
const mongoose = require("mongoose");
const settingsService = require("../src/services/settingsService");
const { updateRange } = require("../src/services/googleSheetsClient");
const columnLetter = require("../src/utils/sheetColumns");
const { DE_STACKS } = require("../src/constants");

const DE_STACK_LABELS = { rdbms: "RDBMS", orm: "ORM", mongodb: "MongoDB" };
const LEADING = ["Group Name", "Member Name", "GitHub Profile", "Project Repo"];

function requireSpreadsheetId() {
  const id = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!id) throw new Error("GOOGLE_SHEETS_GROUP_PROJECT_ID is not set.");
  return id;
}

async function writeFlatTabHeader(spreadsheetId, tabName, rubric) {
  const header = [...LEADING, ...rubric.map((c) => c.label), "Final Marks", "Remarks"];
  const lastColumn = columnLetter(header.length - 1);
  await updateRange(spreadsheetId, `'${tabName}'!A1:${lastColumn}1`, [header]);
  console.log(`${tabName}: wrote ${header.length} header columns (${rubric.length} rubric criteria).`);
}

async function writeDeTabHeader(spreadsheetId, deRubrics) {
  const header = [...LEADING, "DB Stack"];
  for (const stack of Object.values(DE_STACKS)) {
    for (const component of deRubrics[stack] || []) {
      header.push(`${DE_STACK_LABELS[stack]}: ${component.label}`);
    }
    header.push(`${DE_STACK_LABELS[stack]} Subtotal`);
  }
  header.push("Final Marks (Computed)", "Remarks");

  const lastColumn = columnLetter(header.length - 1);
  await updateRange(spreadsheetId, `'DE'!A1:${lastColumn}1`, [header]);
  console.log(`DE: wrote ${header.length} header columns.`);
}

async function run() {
  await connectDB();
  const spreadsheetId = requireSpreadsheetId();
  const rubrics = await settingsService.getCapstoneRubrics();

  await writeFlatTabHeader(spreadsheetId, "ASD", rubrics.asd);
  await writeFlatTabHeader(spreadsheetId, "ISD", rubrics.isd);
  await writeDeTabHeader(spreadsheetId, rubrics.de);

  await mongoose.disconnect();
  console.log("Done.");
}

run().catch((error) => {
  console.error("Backfill failed:", error.message);
  process.exit(1);
});
