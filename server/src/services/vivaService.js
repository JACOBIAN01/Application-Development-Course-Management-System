const { appendRow, clearRange, updateRange } = require("./googleSheetsClient");
const { readAllRows, findRowByUrn } = require("./rosterSheetRows");
const { getSpreadsheetId } = require("../config/sheetsConfig");
const AppError = require("../utils/AppError");
const parseMarkCell = require("../utils/parseMarkCell");

const SHEET_NAME = "Viva Marks";
const ENV_PREFIX = "GOOGLE_SHEETS_VIVA_MARKS_ID";
const DATA_RANGE = `'${SHEET_NAME}'!A2:D`;
// Narrower than the sheet's full width, same rationale as
// marksPortalService.APPEND_RANGE: values.append aligns the appended
// row's columns against the range given, so this stays exactly as wide
// as what's actually written here (URN, Name) - the Viva mark is left
// blank for faculty to fill in later.
const APPEND_RANGE = `'${SHEET_NAME}'!A:B`;
// Full-width append, used only by moveRosterRow below when carrying over an
// already-entered viva score to a new campus's sheet.
const FULL_APPEND_RANGE = `'${SHEET_NAME}'!A:D`;
// Used by setVivaMark when the student has no row yet: URN, Name, Viva.
const MARK_APPEND_RANGE = `'${SHEET_NAME}'!A:C`;

// There is a single viva (column C). Column D held the old "Viva 2" mark:
// it is no longer read or written, but is never cleared either, and
// moveRosterRow still carries the full row so no existing data is lost.
const COLUMN = { URN: 0, NAME: 1, VIVA: 2 };
const ROW_WIDTH = 4;

async function findByUrn(spreadsheetId, urn) {
  const rows = await readAllRows(spreadsheetId, DATA_RANGE);
  return findRowByUrn(rows, urn, COLUMN.URN);
}

// A student without a URN, without a matching campus, or one not yet
// listed in the sheet, simply has no marks published - "Not Evaluated" is
// a display concern for the frontend, not an error here.
async function getVivaMarks(urn, campusName) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return { viva: null };
  }

  let match;
  try {
    match = await findByUrn(spreadsheetId, urn);
  } catch (error) {
    throw new AppError("Unable to load viva marks right now. Please try again.", 502);
  }

  if (!match) {
    return { viva: null };
  }

  return { viva: parseMarkCell(match.row[COLUMN.VIVA]) };
}

// Many students' marks from one campus sheet in a single read (the staff
// agenda), instead of one full-sheet read per student. Throws on Sheets
// failure - the caller decides how to degrade.
async function getVivaMarksForUrns(urns, campusName) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  const result = new Map();
  if (!spreadsheetId || urns.length === 0) {
    return result;
  }
  const rows = await readAllRows(spreadsheetId, DATA_RANGE);
  for (const urn of urns) {
    const match = findRowByUrn(rows, urn, COLUMN.URN);
    result.set(urn, match ? parseMarkCell(match.row[COLUMN.VIVA]) : null);
  }
  return result;
}

function sameMark(a, b) {
  return (a ?? null) === (b ?? null);
}

// Staff-entered viva mark, written straight to the campus's Viva Marks
// sheet (the only place viva marks live - never MongoDB). Unlike the
// roster helpers below this is NOT best-effort: staff must know if the
// mark didn't land. `expectedOldValue` is what the staff member saw when
// they loaded the student; if the sheet has changed since (someone edited
// it by hand), refuse with 409 unless `force` is set, so an overwrite is
// always a deliberate choice. `value` must already be validated (number
// or null - null clears the cell).
async function setVivaMark({ urn, name, campusName, value, expectedOldValue, force = false }) {
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn) {
    throw new AppError("This student has no URN, so their viva mark can't be saved.", 400);
  }
  if (!spreadsheetId) {
    throw new AppError("No Viva Marks sheet is configured for this campus.", 400);
  }

  try {
    const match = await findByUrn(spreadsheetId, urn);
    const currentValue = match ? parseMarkCell(match.row[COLUMN.VIVA]) : null;

    if (!force && !sameMark(currentValue, expectedOldValue)) {
      throw new AppError(
        "The viva mark in the sheet changed since you loaded it. Reload to see the latest value.",
        409,
        "VIVA_MARK_CONFLICT"
      );
    }

    const cellValue = value ?? "";
    if (match) {
      await updateRange(spreadsheetId, `'${SHEET_NAME}'!C${match.rowNumber}`, [[cellValue]]);
    } else {
      await appendRow(spreadsheetId, MARK_APPEND_RANGE, [[urn, name, cellValue]]);
    }

    return { oldValue: currentValue, newValue: value ?? null };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    console.error("Failed to write viva mark to Viva Marks sheet:", error.message);
    throw new AppError("Unable to save the viva mark right now. Please try again.", 502);
  }
}

function isVivaSheetConfigured(campusName) {
  return Boolean(getSpreadsheetId(ENV_PREFIX, campusName));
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

module.exports = {
  getVivaMarks,
  getVivaMarksForUrns,
  setVivaMark,
  isVivaSheetConfigured,
  ensureRosterRow,
  clearRosterRow,
  moveRosterRow,
};
