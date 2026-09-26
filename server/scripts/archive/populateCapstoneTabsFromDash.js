// One-time population: writes the header row and one row per (group,
// member) into the 3 capstone sheet tabs (ASD/ISD/DE), sourcing Group
// Name / Member Name / URN / GitHub Profile / Project Repo directly from
// the existing "Dash" tab (Group Project MasterSheet).
//
// READ-ONLY against Dash - only readRange is ever called on it, never
// updateRange/appendRow. Idempotent and safe to re-run: header rows are
// always overwritten with the current rubric config, and a URN that
// already has a row in a tab is left alone rather than duplicated. Does
// not touch marks/rubric/final/remarks cells for any row that already
// exists.
//
// Run manually:
//   node scripts/populateCapstoneTabsFromDash.js
require("dotenv").config();

const connectDB = require("../../src/config/db");
const mongoose = require("mongoose");
const settingsService = require("../../src/services/settingsService");
const { readRange, updateRange, appendRow } = require("../../src/services/googleSheetsClient");
const columnLetter = require("../../src/utils/sheetColumns");
const { DE_STACKS } = require("../../src/constants");

const DASH_SHEET = "Dash";
// Same layout teamRosterService.js already uses for this tab.
const DASH_COLUMN = {
  GROUP_NAME: 0,
  MEMBER_NAME: [1, 4, 7],
  MEMBER_URN: [2, 5, 8],
  MEMBER_GITHUB: [3, 6, 9],
  PROJECT_REPO: 10,
};

const TABS = ["ASD", "ISD", "DE"];
const DE_STACK_LABELS = { rdbms: "RDBMS", orm: "ORM", mongodb: "MongoDB" };
const LEADING = ["Group Name", "Member Name", "URN", "GitHub Profile", "Project Repo"];

function requireSpreadsheetId() {
  const id = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!id) throw new Error("GOOGLE_SHEETS_GROUP_PROJECT_ID is not set.");
  return id;
}

function norm(value) {
  return (value || "").trim().toLowerCase();
}

async function writeHeader(spreadsheetId, tabName, header) {
  const lastColumn = columnLetter(header.length - 1);
  await updateRange(spreadsheetId, `'${tabName}'!A1:${lastColumn}1`, [header]);
  console.log(`${tabName}: wrote ${header.length} header columns.`);
}

// Read-only against Dash.
async function readDashMembers(spreadsheetId) {
  const rows = await readRange(spreadsheetId, `'${DASH_SHEET}'!A2:K`);
  const members = [];
  for (const row of rows) {
    const groupName = (row[DASH_COLUMN.GROUP_NAME] || "").trim();
    if (!groupName) continue;
    const projectRepo = (row[DASH_COLUMN.PROJECT_REPO] || "").trim();
    for (let i = 0; i < 3; i += 1) {
      const name = (row[DASH_COLUMN.MEMBER_NAME[i]] || "").trim();
      const urn = (row[DASH_COLUMN.MEMBER_URN[i]] || "").trim();
      const github = (row[DASH_COLUMN.MEMBER_GITHUB[i]] || "").trim();
      if (!name && !urn) continue; // empty member slot
      members.push({ groupName, name, urn, github, projectRepo });
    }
  }
  return members;
}

async function populateTab(spreadsheetId, tabName, members) {
  const existingRows = await readRange(spreadsheetId, `'${tabName}'!C2:C`);
  const existingUrns = new Set(existingRows.map((row) => norm(row[0])));

  let created = 0;
  let skippedNoUrn = 0;
  for (const member of members) {
    if (!member.urn) {
      skippedNoUrn += 1;
      continue;
    }
    const key = norm(member.urn);
    if (existingUrns.has(key)) continue;

    await appendRow(spreadsheetId, `'${tabName}'!A:E`, [[member.groupName, member.name, member.urn, member.github, member.projectRepo]]);
    existingUrns.add(key);
    created += 1;
  }
  console.log(`${tabName}: ${created} row(s) created, ${skippedNoUrn} member(s) skipped (no URN in Dash).`);
}

async function run() {
  await connectDB();
  const spreadsheetId = requireSpreadsheetId();
  const rubrics = await settingsService.getCapstoneRubrics();

  await writeHeader(spreadsheetId, "ASD", [...LEADING, ...rubrics.asd.map((c) => c.label), "Final Marks", "Remarks"]);
  await writeHeader(spreadsheetId, "ISD", [...LEADING, ...rubrics.isd.map((c) => c.label), "Final Marks", "Remarks"]);

  const deHeader = [...LEADING, "DB Stack"];
  for (const stack of Object.values(DE_STACKS)) {
    for (const component of rubrics.de[stack] || []) {
      deHeader.push(`${DE_STACK_LABELS[stack]}: ${component.label}`);
    }
    deHeader.push(`${DE_STACK_LABELS[stack]} Subtotal`);
  }
  deHeader.push("Final Marks (Computed)", "Remarks");
  await writeHeader(spreadsheetId, "DE", deHeader);

  const members = await readDashMembers(spreadsheetId);
  console.log(`Read ${members.length} member row(s) from Dash (read-only).`);

  for (const tabName of TABS) {
    await populateTab(spreadsheetId, tabName, members);
  }

  await mongoose.disconnect();
  console.log("Done.");
}

run().catch((error) => {
  console.error("Populate failed:", error.message);
  process.exit(1);
});
