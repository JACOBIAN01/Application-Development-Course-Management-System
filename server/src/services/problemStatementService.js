const { readRange, updateRange } = require("./googleSheetsClient");
const AppError = require("../utils/AppError");

const SHEET_NAME = "Problem Statements";
const DATA_RANGE = `'${SHEET_NAME}'!A2:E`;
const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_PROBLEM_STATEMENTS_ID;

const COLUMN = { PS_NUMBER: 0, TITLE: 1, DESCRIPTION: 2, STATUS: 3, URN: 4 };
const CHOSEN = "Chosen";
const NOT_CHOSEN = "Not Chosen";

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
    // Informational only - a single global cell, last-writer-wins across
    // campuses. Real exclusivity is per-campus and enforced in MongoDB
    // (see projectService.selectProblemStatement); this is never used to
    // decide whether a problem statement is available to pick.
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

// Best-effort mirror: the student's selection is already the authoritative
// record in our database by the time this runs, so a Sheets write failure
// here must not fail their request.
async function markChosen(problemStatement, studentIdentifier) {
  try {
    await updateRange(
      SPREADSHEET_ID,
      `'${SHEET_NAME}'!D${problemStatement.rowNumber}:E${problemStatement.rowNumber}`,
      [[CHOSEN, studentIdentifier]]
    );
  } catch (error) {
    console.error("Failed to write problem statement selection back to Google Sheets:", error.message);
  }
}

// Best-effort mirror, same rationale as markChosen: releases a previously
// chosen row back to Not Chosen when a student uses their one allowed
// change to pick a different problem statement. If the row can no longer
// be found (e.g. the sheet was edited), there's nothing to release.
async function releaseChosen(previousSheetId) {
  try {
    const all = await readAll();
    const match = all.find((ps) => ps.sheetId === previousSheetId);
    if (!match) {
      return;
    }
    await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!D${match.rowNumber}:E${match.rowNumber}`, [
      [NOT_CHOSEN, ""],
    ]);
  } catch (error) {
    console.error("Failed to release previous problem statement selection back to Google Sheets:", error.message);
  }
}

module.exports = { readAll, findBySheetId, markChosen, releaseChosen };
