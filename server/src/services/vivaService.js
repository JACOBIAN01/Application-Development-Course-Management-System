const { readRange } = require("./googleSheetsClient");
const AppError = require("../utils/AppError");

const SHEET_NAME = "Viva Marks";
const DATA_RANGE = `'${SHEET_NAME}'!A2:D`;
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

module.exports = { getVivaMarks };
