const { readRange, updateRange, appendRow, clearRange } = require("./googleSheetsClient");
const { PROJECT_TYPES } = require("../constants");
const AppError = require("../utils/AppError");

// Sheet-name-qualified ranges, same convention as problemStatementService/
// vivaService. Confirmed live: an unqualified range (no sheet name) works
// for reads/single-cell updates but silently misplaces data with
// values.append - the sheet name prefix avoids that entirely.
const SHEET_NAME = "Sheet1";
const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_MARKS_PORTAL_ID;
const DATA_RANGE = `'${SHEET_NAME}'!A2:N`;
// Narrower than the sheet's full width (N columns) on purpose: values.append
// aligns the appended row's columns against the existing data shape within
// the given range, and a mismatch between a wide range and a narrower
// values array causes it to misplace the values (confirmed live) - keeping
// this range exactly as wide as what's actually written here avoids that.
const APPEND_RANGE = `'${SHEET_NAME}'!A:C`;

// Columns L and M (originally Viva 1/Viva 2) are intentionally unused -
// viva marks stay solely on the dedicated Viva Marks sheet (Phase 12).
const COLUMN = {
  URN: 0,
  NAME: 1,
  EMAIL: 2,
  MAJOR_REPO: 3,
  TERMINAL_REPO: 4,
  DESKTOP_REPO: 5,
  MOBILE_REPO: 6,
  MAJOR_MARKS: 7,
  TERMINAL_MARKS: 8,
  DESKTOP_MARKS: 9,
  MOBILE_MARKS: 10,
  TOTAL_MARKS: 13,
};

const COLUMN_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"];

const REPO_COLUMN_BY_PROJECT_TYPE = {
  [PROJECT_TYPES.MAJOR_PROJECT]: COLUMN.MAJOR_REPO,
  [PROJECT_TYPES.MINOR_PROJECT_1]: COLUMN.TERMINAL_REPO,
  [PROJECT_TYPES.MINOR_PROJECT_2]: COLUMN.DESKTOP_REPO,
  [PROJECT_TYPES.MINOR_PROJECT_3]: COLUMN.MOBILE_REPO,
};

function parseMark(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function readAll() {
  const rows = await readRange(SPREADSHEET_ID, DATA_RANGE);
  return rows.map((row, index) => ({ row, rowNumber: index + 2 }));
}

async function findByUrn(urn) {
  const rows = await readAll();
  return rows.find(({ row }) => row[COLUMN.URN] === urn) || null;
}

// Best-effort, self-healing: creates a roster row for this URN if one
// doesn't already exist. Never throws - a Sheets failure here must not
// fail the caller's real request (registration, or a repository
// submission that needs a row to update).
async function ensureRosterRow({ urn, name, email }) {
  if (!urn) {
    return;
  }

  try {
    const existing = await findByUrn(urn);
    if (existing) {
      return;
    }

    await appendRow(SPREADSHEET_ID, APPEND_RANGE, [[urn, name, email]]);
  } catch (error) {
    console.error("Failed to add roster row to Marks Portal sheet:", error.message);
  }
}

// Best-effort, self-healing: updates the repo-link column matching
// projectType for this URN's row, creating the row first if it doesn't
// exist yet (e.g. their registration-time write failed, or they
// registered before this sheet existed).
async function updateRepositoryLink({ urn, name, email, projectType, repoUrl }) {
  if (!urn) {
    return;
  }

  const column = REPO_COLUMN_BY_PROJECT_TYPE[projectType];
  if (column === undefined) {
    return;
  }

  try {
    let match = await findByUrn(urn);
    if (!match) {
      await ensureRosterRow({ urn, name, email });
      match = await findByUrn(urn);
    }
    if (!match) {
      return;
    }

    const columnLetter = COLUMN_LETTERS[column];
    await updateRange(SPREADSHEET_ID, `'${SHEET_NAME}'!${columnLetter}${match.rowNumber}`, [[repoUrl]]);
  } catch (error) {
    console.error("Failed to update repository link in Marks Portal sheet:", error.message);
  }
}

// Admin cleanup (Phase 25), best-effort: blanks a single repo-link cell,
// e.g. after an admin clears/resets a project. Never throws - undoing a
// submission in the app must succeed even if this mirror write fails.
async function clearRepositoryLink({ urn, projectType }) {
  if (!urn) {
    return;
  }

  const column = REPO_COLUMN_BY_PROJECT_TYPE[projectType];
  if (column === undefined) {
    return;
  }

  try {
    const match = await findByUrn(urn);
    if (!match) {
      return;
    }

    const columnLetter = COLUMN_LETTERS[column];
    await clearRange(SPREADSHEET_ID, `'${SHEET_NAME}'!${columnLetter}${match.rowNumber}`);
  } catch (error) {
    console.error("Failed to clear repository link in Marks Portal sheet:", error.message);
  }
}

// Admin cleanup (Phase 25), best-effort: blanks the student's entire
// roster row (rather than deleting the row outright, which would shift
// every row below it and risk racing a concurrent read/write). Never
// throws - removing a student's account must succeed even if this
// mirror write fails.
async function clearRosterRow(urn) {
  if (!urn) {
    return;
  }

  try {
    const match = await findByUrn(urn);
    if (!match) {
      return;
    }

    await clearRange(SPREADSHEET_ID, `'${SHEET_NAME}'!A${match.rowNumber}:N${match.rowNumber}`);
  } catch (error) {
    console.error("Failed to clear roster row in Marks Portal sheet:", error.message);
  }
}

// Read-only: a student without a URN, or one not yet listed in the sheet,
// simply has no marks published - "Not Evaluated" is a display concern
// for the frontend, not an error here (same convention as viva marks). A
// genuine Sheets read failure, unlike the write helpers above, does
// propagate - this is the primary thing the caller asked for, not a
// side-effect of something else.
async function getMarksForUrn(urn) {
  const empty = { majorProject: null, terminalProject: null, desktopProject: null, mobileProject: null, total: null };

  if (!urn) {
    return empty;
  }

  let match;
  try {
    match = await findByUrn(urn);
  } catch (error) {
    throw new AppError("Unable to load marks right now. Please try again.", 502);
  }

  if (!match) {
    return empty;
  }

  const { row } = match;
  return {
    majorProject: parseMark(row[COLUMN.MAJOR_MARKS]),
    terminalProject: parseMark(row[COLUMN.TERMINAL_MARKS]),
    desktopProject: parseMark(row[COLUMN.DESKTOP_MARKS]),
    mobileProject: parseMark(row[COLUMN.MOBILE_MARKS]),
    total: parseMark(row[COLUMN.TOTAL_MARKS]),
  };
}

module.exports = {
  ensureRosterRow,
  updateRepositoryLink,
  clearRepositoryLink,
  clearRosterRow,
  getMarksForUrn,
};
