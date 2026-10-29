const { readRange, updateRange } = require("./googleSheetsClient");
const AppError = require("../utils/AppError");

const SHEET_NAME = "Problem Statements";
const DATA_RANGE = `'${SHEET_NAME}'!A2:Z`;
const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_PROBLEM_STATEMENTS_ID;

const COLUMN = { PS_NUMBER: 0, TITLE: 1, DESCRIPTION: 2, STATUS: 3, URN: 4 };
// Per-campus email columns live to the right of the original A-E layout.
const FIRST_CAMPUS_COLUMN = 5;
const CAMPUS_HEADER_SUFFIX = " Email";
const campusColumnCache = new Map();
const CHOSEN = "Chosen";
const NOT_CHOSEN = "Not Chosen";
// Admin-set, manual designation (not written by the app) marking a problem
// statement as unlimited - selectable by any number of students at once,
// bypassing per-campus exclusivity entirely. See projectService.selectProblemStatement.
const SHARED = "Shared";

function toProblemStatement(row, index) {
  const sheetId = row[COLUMN.PS_NUMBER];
  const title = row[COLUMN.TITLE];

  if (!sheetId || !title) {
    return null;
  }

  return {
    sheetId,
    title,
    description: row[COLUMN.DESCRIPTION] || "",
    // Mostly informational (a single global cell, last-writer-wins across
    // campuses - real exclusivity is per-campus and enforced in MongoDB,
    // see projectService.selectProblemStatement). The one value that IS
    // authoritative is "Shared": an admin sets it manually to mark a row
    // as unlimited, and the app never overwrites it with Chosen/Not Chosen.
    status: row[COLUMN.STATUS] || NOT_CHOSEN,
    rowNumber: index + 2, // data starts at row 2; header is row 1
  };
}

async function readAll() {
  let rows;
  try {
    rows = await readRange(SPREADSHEET_ID, DATA_RANGE);
  } catch (error) {
    throw new AppError("Unable to load problem statements right now. Please try again.", 502);
  }
  return rows.map(toProblemStatement).filter(Boolean);
}

async function findBySheetId(sheetId) {
  const all = await readAll();
  const match = all.find((ps) => ps.sheetId === sheetId);
  if (!match) {
    throw new AppError("Problem statement not found.", 404);
  }
  return match;
}

function columnLetter(index) {
  let letter = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letter = String.fromCharCode(65 + ((n - 1) % 26)) + letter;
  }
  return letter;
}

function campusHeader(campusName) {
  return `${campusName}${CAMPUS_HEADER_SUFFIX}`;
}

async function readHeaderRow() {
  const rows = await readRange(SPREADSHEET_ID, `'${SHEET_NAME}'!1:1`);
  return rows[0] || [];
}

// Finds the "<Campus> Email" column by header, creating the header in the
// first empty cell right of the original layout when it doesn't exist yet.
// Never overwrites a non-empty cell and never inserts/deletes columns.
async function ensureCampusColumn(campusName) {
  if (campusColumnCache.has(campusName)) {
    return campusColumnCache.get(campusName);
  }

  const header = campusHeader(campusName).toLowerCase();
  const headers = await readHeaderRow();
  let index = headers.findIndex((cell, i) => i >= FIRST_CAMPUS_COLUMN && String(cell).trim().toLowerCase() === header);

  if (index === -1) {
    index = FIRST_CAMPUS_COLUMN;
    while (headers[index]) {
      index += 1;
    }
    await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!${columnLetter(index)}1`, [[campusHeader(campusName)]]);
  }

  campusColumnCache.set(campusName, index);
  return index;
}

// Renames a campus's header so its recorded emails stay attached. If the
// old header doesn't exist, the next write simply creates the new one.
async function renameCampusColumn(oldName, newName) {
  try {
    campusColumnCache.delete(oldName);
    campusColumnCache.delete(newName);
    const headers = await readHeaderRow();
    const oldHeader = campusHeader(oldName).toLowerCase();
    const index = headers.findIndex((cell, i) => i >= FIRST_CAMPUS_COLUMN && String(cell).trim().toLowerCase() === oldHeader);
    if (index === -1) {
      return;
    }
    await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!${columnLetter(index)}1`, [[campusHeader(newName)]]);
  } catch (error) {
    console.error("Failed to rename campus column on the problem statements sheet:", error.message);
  }
}

async function writeCampusCell(campusName, rowNumber, value) {
  const index = await ensureCampusColumn(campusName);
  await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!${columnLetter(index)}${rowNumber}`, [[value]]);
}

// Best-effort mirror: the student's selection is already the authoritative
// record in our database by the time this runs, so a Sheets write failure
// here must not fail their request. When campusName is given, the email is
// also recorded in that campus's own column (D:E are last-writer-wins
// across campuses).
async function markChosen(problemStatement, studentIdentifier, campusName) {
  try {
    await updateRange(
      SPREADSHEET_ID,
      `'${SHEET_NAME}'!D${problemStatement.rowNumber}:E${problemStatement.rowNumber}`,
      [[CHOSEN, studentIdentifier]]
    );
  } catch (error) {
    console.error("Failed to write problem statement selection back to Google Sheets:", error.message);
  }

  if (!campusName) {
    return;
  }
  try {
    await writeCampusCell(campusName, problemStatement.rowNumber, studentIdentifier);
  } catch (error) {
    console.error("Failed to write campus problem statement selection to Google Sheets:", error.message);
  }
}

// Best-effort mirror, same rationale as markChosen: releases a previously
// chosen row back to Not Chosen when a student uses their one allowed
// change to pick a different problem statement. If the row can no longer
// be found (e.g. the sheet was edited), there's nothing to release.
async function releaseChosen(previousSheetId, campusName) {
  try {
    const all = await readAll();
    const match = all.find((ps) => ps.sheetId === previousSheetId);
    if (!match) {
      return;
    }
    await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!D${match.rowNumber}:E${match.rowNumber}`, [
      [NOT_CHOSEN, ""],
    ]);
    if (campusName) {
      await writeCampusCell(campusName, match.rowNumber, "");
    }
  } catch (error) {
    console.error("Failed to release previous problem statement selection back to Google Sheets:", error.message);
  }
}

module.exports = {
  readAll,
  findBySheetId,
  markChosen,
  releaseChosen,
  ensureCampusColumn,
  renameCampusColumn,
  writeCampusCell,
  SHARED,
};
