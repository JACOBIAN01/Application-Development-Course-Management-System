const { readRange, appendRow } = require("./googleSheetsClient");
const AppError = require("../utils/AppError");

const SHEET_NAME = "Viva Marks";
const DATA_RANGE = `'${SHEET_NAME}'!A2:D`;
// Narrower than the sheet's full width, same rationale as
// marksPortalService.APPEND_RANGE: values.append aligns the appended
// row's columns against the range given, so this stays exactly as wide
// as what's actually written here (URN, Name) - Viva 1/2 are left blank
// for faculty to fill in later.
const APPEND_RANGE = `'${SHEET_NAME}'!A:B`;
const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_VIVA_MARKS_ID;

const COLUMN = { URN: 0, NAME: 1, VIVA1: 2, VIVA2: 3 };

function parseMark(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// A student without a URN, or one not yet listed in the sheet, simply has
// no marks published - "Not Evaluated" is a display concern for the
// frontend, not an error here.
async function getVivaMarks(urn) {
  if (!urn) {
    return { viva1: null, viva2: null };
  }

  let rows;
  try {
    rows = await readRange(SPREADSHEET_ID, DATA_RANGE);
  } catch (error) {
    throw new AppError("Unable to load viva marks right now. Please try again.", 502);
  }

  const match = rows.find((row) => row[COLUMN.URN] === urn);
  if (!match) {
    return { viva1: null, viva2: null };
  }

  return {
    viva1: parseMark(match[COLUMN.VIVA1]),
    viva2: parseMark(match[COLUMN.VIVA2]),
  };
}

// Best-effort, self-healing, same pattern as
// marksPortalService.ensureRosterRow: creates a roster row for this URN
// if one doesn't already exist. Never throws - a Sheets failure here
// must not fail the caller's real request (registration).
async function ensureRosterRow({ urn, name }) {
  if (!urn) {
    return;
  }

  try {
    const rows = await readRange(SPREADSHEET_ID, DATA_RANGE);
    const existing = rows.find((row) => row[COLUMN.URN] === urn);
    if (existing) {
      return;
    }

    await appendRow(SPREADSHEET_ID, APPEND_RANGE, [[urn, name]]);
  } catch (error) {
    console.error("Failed to add roster row to Viva Marks sheet:", error.message);
  }
}

module.exports = { getVivaMarks, ensureRosterRow };
