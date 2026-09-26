// One-time (re-runnable) fix: the "Dash" tab of the Group Project MasterSheet
// was set up without a URN column per member (only Name + GitHub Account),
// which the team sync in teamRosterService.js requires to identify students.
// This inserts a URN column right after each member's Name column (matching
// the layout teamRosterService.js already expects: Name, URN, GitHub per
// slot) and fills it by matching each member's name against a roster list
// (name -> URN) supplied by course staff. Ambiguous (duplicate name in the
// roster with different URNs) or unmatched names are left blank and
// reported, never guessed.
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const {
  readRange,
  updateRange,
  getSheetId,
  insertColumnBefore,
} = require("../../src/services/googleSheetsClient");

const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
const SHEET_NAME = "Dash";
const ROSTER_FILE = process.argv[2];

function normalizeName(name) {
  return (name || "")
    .toLowerCase()
    .replace(/[.\s]+/g, " ")
    .trim();
}

function loadRoster(filePath) {
  const lines = fs.readFileSync(filePath, "utf8").split("\n");
  const byName = new Map();

  for (const line of lines) {
    if (!line.trim()) continue;
    const [name, urn] = line.split("\t");
    if (!name || !urn) continue;
    const key = normalizeName(name);
    const trimmedUrn = urn.trim();

    if (!byName.has(key)) {
      byName.set(key, new Set());
    }
    byName.get(key).add(trimmedUrn);
  }

  return byName;
}

function resolveUrn(roster, name, unmatched, ambiguous) {
  const key = normalizeName(name);
  if (!key) return "";

  const urns = roster.get(key);
  if (!urns) {
    unmatched.push(name);
    return "";
  }
  if (urns.size > 1) {
    ambiguous.push({ name, urns: [...urns] });
    return "";
  }
  return [...urns][0];
}

async function run() {
  if (!SPREADSHEET_ID) {
    throw new Error("GOOGLE_SHEETS_GROUP_PROJECT_ID is not set.");
  }
  if (!ROSTER_FILE) {
    throw new Error("Usage: node fillGroupProjectUrns.js <roster.tsv> [--dry-run]");
  }
  const dryRun = process.argv.includes("--dry-run");

  const roster = loadRoster(path.resolve(ROSTER_FILE));
  console.log(`Loaded ${roster.size} distinct roster name(s).`);

  const rows = await readRange(SPREADSHEET_ID, `'${SHEET_NAME}'!A1:M500`);
  const dataRows = rows.slice(1).filter((row) => (row[0] || "").trim());
  console.log(`Found ${dataRows.length} data row(s) in "${SHEET_NAME}".`);

  const unmatched = [];
  const ambiguous = [];
  const urnColumns = [[], [], []]; // member 1, 2, 3

  dataRows.forEach((row, rowIndex) => {
    const groupName = row[0];
    const names = [row[1], row[3], row[5]]; // B, D, F (current, pre-insert layout)
    names.forEach((name, i) => {
      const before = ambiguous.length;
      const urn = name && name.trim() ? resolveUrn(roster, name, unmatched, ambiguous) : "";
      if (ambiguous.length > before) {
        ambiguous[ambiguous.length - 1].row = rowIndex + 2;
        ambiguous[ambiguous.length - 1].group = groupName;
      }
      urnColumns[i].push([urn]);
    });
  });

  console.log(`Matched: ${urnColumns.flat().filter(([v]) => v).length}`);
  console.log(`Unmatched (${unmatched.length}):`, unmatched);
  console.log(`Ambiguous (${ambiguous.length}):`, ambiguous);

  if (dryRun) {
    console.log("Dry run - no changes written.");
    return;
  }

  const sheetId = await getSheetId(SPREADSHEET_ID, SHEET_NAME);
  if (sheetId === null) {
    throw new Error(`Sheet tab "${SHEET_NAME}" not found.`);
  }

  // Insert URN columns right after each Name column. Indices shift after
  // each insert, so member 1's URN goes in at column index 2 (after B),
  // member 2's at index 5 (after the now-shifted D->E), member 3's at
  // index 8 (after the now-shifted F->H) - see teamRosterService.js's
  // COLUMN mapping, which this layout is built to match exactly.
  await insertColumnBefore(SPREADSHEET_ID, sheetId, 2);
  await insertColumnBefore(SPREADSHEET_ID, sheetId, 5);
  await insertColumnBefore(SPREADSHEET_ID, sheetId, 8);

  await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!C1:C1`, [["Member 1 URN"]]);
  await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!F1:F1`, [["Member 2 URN"]]);
  await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!I1:I1`, [["Member 3 URN"]]);

  const lastRow = 1 + dataRows.length;
  await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!C2:C${lastRow}`, urnColumns[0]);
  await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!F2:F${lastRow}`, urnColumns[1]);
  await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!I2:I${lastRow}`, urnColumns[2]);

  console.log("Done. URN columns inserted and filled.");
}

run().catch((error) => {
  console.error("Fill failed:", error);
  process.exit(1);
});
