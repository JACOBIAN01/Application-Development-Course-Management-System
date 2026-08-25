const { readRange, appendRow, clearRange } = require("./googleSheetsClient");
const { getSpreadsheetId } = require("../config/sheetsConfig");
const AppError = require("../utils/AppError");

const SHEET_NAME = "Viva Marks";
const ENV_PREFIX = "GOOGLE_SHEETS_VIVA_MARKS_ID";
const DATA_RANGE = `'${SHEET_NAME}'!A2:D`;
// Narrower than the sheet's full width, same rationale as
// marksPortalService.APPEND_RANGE: values.append aligns the appended
// row's columns against the range given, so this stays exactly as wide
// as what's actually written here (URN, Name) - Viva 1/2 are left blank
// for faculty to fill in later.
const APPEND_RANGE = `'${SHEET_NAME}'!A:B`;
// Full-width append, used only by moveRosterRow below when carrying over an
// already-entered viva score to a new campus's sheet.
const FULL_APPEND_RANGE = `'${SHEET_NAME}'!A:D`;

const COLUMN = { URN: 0, NAME: 1, VIVA1: 2, VIVA2: 3 };
const ROW_WIDTH = 4;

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

// A student without a URN, without a matching campus, or one not yet
// listed in the sheet, simply has no marks published - "Not Evaluated" is
// a display concern for the frontend, not an error here.
async function getVivaMarks(urn, campusName) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return { viva1: null, viva2: null };
  }

  let match;
  try {
    match = await findByUrn(spreadsheetId, urn);
  } catch (error) {
    throw new AppError("Unable to load viva marks right now. Please try again.", 502);
  }

  if (!match) {
    return { viva1: null, viva2: null };
  }

  const { row } = match;
  return {
    viva1: parseMark(row[COLUMN.VIVA1]),
    viva2: parseMark(row[COLUMN.VIVA2]),
  };
}

// Best-effort, self-healing, same pattern as
// marksPortalService.ensureRosterRow: creates a roster row for this URN
// in the given campus's Viva Marks sheet if one doesn't already exist.
// Never throws - a Sheets failure here must not fail the caller's real
// request (registration). No campusName is a legitimate no-op.
async function ensureRosterRow({ urn, name, campusName }) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return;
  }

  try {
    const existing = await findByUrn(spreadsheetId, urn);
    if (existing) {
      return;
    }

    await appendRow(spreadsheetId, APPEND_RANGE, [[urn, name]]);
  } catch (error) {
    console.error("Failed to add roster row to Viva Marks sheet:", error.message);
  }
}

// Admin cleanup, best-effort, mirrors marksPortalService.clearRosterRow:
// blanks the student's entire roster row rather than deleting it outright
// (deleting would shift every row below it).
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

    await clearRange(spreadsheetId, `'${SHEET_NAME}'!A${match.rowNumber}:D${match.rowNumber}`);
  } catch (error) {
    console.error("Failed to clear roster row in Viva Marks sheet:", error.message);
  }
}

// Best-effort: moves a student's viva roster row when their campus
// changes, preserving any viva scores already entered - the only copy of
// that data that exists anywhere (never stored in MongoDB). Mirrors
// marksPortalService.moveRosterRow.
async function moveRosterRow({ urn, name, fromCampusName, toCampusName }) {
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
        await clearRange(fromSpreadsheetId, `'${SHEET_NAME}'!A${match.rowNumber}:D${match.rowNumber}`);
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
      await appendRow(toSpreadsheetId, FULL_APPEND_RANGE, [row]);
    } else {
      await appendRow(toSpreadsheetId, APPEND_RANGE, [[urn, name]]);
    }
  } catch (error) {
    console.error("Failed to move roster row between Viva Marks sheets:", error.message);
  }
}

module.exports = { getVivaMarks, ensureRosterRow, clearRosterRow, moveRosterRow };
