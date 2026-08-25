const { readRange, updateRange, appendRow, clearRange } = require("./googleSheetsClient");
const { getSpreadsheetId } = require("../config/sheetsConfig");
const { PROJECT_TYPES } = require("../constants");
const AppError = require("../utils/AppError");

// Sheet-name-qualified ranges, same convention as problemStatementService/
// vivaService. Confirmed live: an unqualified range (no sheet name) works
// for reads/single-cell updates but silently misplaces data with
// values.append - the sheet name prefix avoids that entirely.
const SHEET_NAME = "Sheet1";
const ENV_PREFIX = "GOOGLE_SHEETS_MARKS_PORTAL_ID";
const DATA_RANGE = `'${SHEET_NAME}'!A2:N`;
// Narrower than the sheet's full width (N columns) on purpose: values.append
// aligns the appended row's columns against the existing data shape within
// the given range, and a mismatch between a wide range and a narrower
// values array causes it to misplace the values (confirmed live) - keeping
// this range exactly as wide as what's actually written here avoids that.
const APPEND_RANGE = `'${SHEET_NAME}'!A:C`;
// Full-width append, used only by moveRosterRow below when carrying over a
// row's existing repo links/marks to a new campus's sheet - same
// range-width-must-match-values-width rule as APPEND_RANGE above.
const FULL_APPEND_RANGE = `'${SHEET_NAME}'!A:N`;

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
const ROW_WIDTH = COLUMN_LETTERS.length;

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

async function readAll(spreadsheetId) {
  const rows = await readRange(spreadsheetId, DATA_RANGE);
  return rows.map((row, index) => ({ row, rowNumber: index + 2 }));
}

async function findByUrn(spreadsheetId, urn) {
  const rows = await readAll(spreadsheetId);
  return rows.find(({ row }) => row[COLUMN.URN] === urn) || null;
}

// Best-effort, self-healing: creates a roster row for this URN in the given
// campus's Marks Portal sheet if one doesn't already exist. Never throws -
// a Sheets failure here must not fail the caller's real request
// (registration, or a repository submission that needs a row to update). No
// campusName (student has no matching campus) is a legitimate no-op, not an
// error - such students are never uploaded to any sheet.
async function ensureRosterRow({ urn, name, email, campusName }) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return;
  }

  try {
    const existing = await findByUrn(spreadsheetId, urn);
    if (existing) {
      return;
    }

    await appendRow(spreadsheetId, APPEND_RANGE, [[urn, name, email]]);
  } catch (error) {
    console.error("Failed to add roster row to Marks Portal sheet:", error.message);
  }
}

// Best-effort, self-healing: updates the repo-link column matching
// projectType for this URN's row, creating the row first if it doesn't
// exist yet (e.g. their registration-time write failed, or they
// registered before this sheet existed).
async function updateRepositoryLink({ urn, name, email, projectType, repoUrl, campusName }) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return;
  }

  const column = REPO_COLUMN_BY_PROJECT_TYPE[projectType];
  if (column === undefined) {
    return;
  }

  try {
    let match = await findByUrn(spreadsheetId, urn);
    if (!match) {
      await ensureRosterRow({ urn, name, email, campusName });
      match = await findByUrn(spreadsheetId, urn);
    }
    if (!match) {
      return;
    }

    const columnLetter = COLUMN_LETTERS[column];
    await updateRange(spreadsheetId, `'${SHEET_NAME}'!${columnLetter}${match.rowNumber}`, [[repoUrl]]);
  } catch (error) {
    console.error("Failed to update repository link in Marks Portal sheet:", error.message);
  }
}

// Admin cleanup (Phase 25), best-effort: blanks a single repo-link cell,
// e.g. after an admin clears/resets a project. Never throws - undoing a
// submission in the app must succeed even if this mirror write fails.
async function clearRepositoryLink({ urn, projectType, campusName }) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return;
  }

  const column = REPO_COLUMN_BY_PROJECT_TYPE[projectType];
  if (column === undefined) {
    return;
  }

  try {
    const match = await findByUrn(spreadsheetId, urn);
    if (!match) {
      return;
    }

    const columnLetter = COLUMN_LETTERS[column];
    await clearRange(spreadsheetId, `'${SHEET_NAME}'!${columnLetter}${match.rowNumber}`);
  } catch (error) {
    console.error("Failed to clear repository link in Marks Portal sheet:", error.message);
  }
}

// Admin cleanup (Phase 25), best-effort: blanks the student's entire
// roster row (rather than deleting the row outright, which would shift
// every row below it and risk racing a concurrent read/write). Never
// throws - removing a student's account must succeed even if this
// mirror write fails.
async function clearRosterRow(urn, campusName) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return;
  }

  try {
    const match = await findByUrn(spreadsheetId, urn);
    if (!match) {
      return;
    }

    await clearRange(spreadsheetId, `'${SHEET_NAME}'!A${match.rowNumber}:N${match.rowNumber}`);
  } catch (error) {
    console.error("Failed to clear roster row in Marks Portal sheet:", error.message);
  }
}

// Best-effort: a student editing their own email whose campus hasn't
// changed just needs the EMAIL cell in their existing row refreshed - no
// need to touch marks/repo columns at all.
async function updateEmailForUrn(urn, email, campusName) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return;
  }

  try {
    const match = await findByUrn(spreadsheetId, urn);
    if (!match) {
      return;
    }

    const columnLetter = COLUMN_LETTERS[COLUMN.EMAIL];
    await updateRange(spreadsheetId, `'${SHEET_NAME}'!${columnLetter}${match.rowNumber}`, [[email]]);
  } catch (error) {
    console.error("Failed to update email in Marks Portal sheet:", error.message);
  }
}

// Best-effort: moves a student's roster row when their campus changes
// (self-service email edit). Marks/repo-link columns are only ever written
// by a faculty member directly into the sheet or by this app mirroring
// MongoDB - they're never stored anywhere else, so a straight
// clear-and-recreate would silently destroy any marks already entered.
// Instead, when both campuses are real, the full old row is read and
// carried over (URN/NAME/EMAIL refreshed, everything else preserved)
// before the old row is cleared.
async function moveRosterRow({ urn, name, email, fromCampusName, toCampusName }) {
  if (!urn) {
    return;
  }

  const fromSpreadsheetId = getSpreadsheetId(ENV_PREFIX, fromCampusName);
  const toSpreadsheetId = getSpreadsheetId(ENV_PREFIX, toCampusName);

  try {
    let preservedRow = null;
    if (fromSpreadsheetId) {
      const match = await findByUrn(fromSpreadsheetId, urn);
      if (match) {
        preservedRow = match.row;
        await clearRange(fromSpreadsheetId, `'${SHEET_NAME}'!A${match.rowNumber}:N${match.rowNumber}`);
      }
    }

    if (!toSpreadsheetId) {
      return;
    }

    const existingAtDestination = await findByUrn(toSpreadsheetId, urn);
    if (existingAtDestination) {
      return;
    }

    if (preservedRow) {
      const row = Array.from({ length: ROW_WIDTH }, (_, index) => preservedRow[index] ?? "");
      row[COLUMN.URN] = urn;
      row[COLUMN.NAME] = name;
      row[COLUMN.EMAIL] = email;
      await appendRow(toSpreadsheetId, FULL_APPEND_RANGE, [row]);
    } else {
      await appendRow(toSpreadsheetId, APPEND_RANGE, [[urn, name, email]]);
    }
  } catch (error) {
    console.error("Failed to move roster row between Marks Portal sheets:", error.message);
  }
}

// Read-only: a student without a URN, without a matching campus, or one
// not yet listed in the sheet, simply has no marks published - "Not
// Evaluated" is a display concern for the frontend, not an error here
// (same convention as viva marks). A genuine Sheets read failure, unlike
// the write helpers above, does propagate - this is the primary thing the
// caller asked for, not a side-effect of something else.
async function getMarksForUrn(urn, campusName) {
  const empty = { majorProject: null, terminalProject: null, desktopProject: null, mobileProject: null, total: null };

  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return empty;
  }

  let match;
  try {
    match = await findByUrn(spreadsheetId, urn);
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
  updateEmailForUrn,
  moveRosterRow,
  getMarksForUrn,
};
