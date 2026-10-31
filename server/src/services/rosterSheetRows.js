const { readRange } = require("./googleSheetsClient");

// Shared by marksPortalService and vivaService: both sheets are one row
// per student, matched by a URN column - this is the read-all-rows +
// find-by-URN pair every one of their write helpers builds on.
async function readAllRows(spreadsheetId, dataRange) {
  const rows = await readRange(spreadsheetId, dataRange);
  return rows.map((row, index) => ({ row, rowNumber: index + 2 }));
}

// URNs are stored uppercase in MongoDB, but sheet cells are typed by hand,
// so compare trimmed + uppercased - otherwise "e25cs001 " in the sheet
// would miss and a caller would append a duplicate row.
function normalizeUrn(value) {
  return String(value ?? "").trim().toUpperCase();
}

function findRowByUrn(rows, urn, urnColumnIndex) {
  const target = normalizeUrn(urn);
  if (!target) {
    return null;
  }
  return rows.find(({ row }) => normalizeUrn(row[urnColumnIndex]) === target) || null;
}

module.exports = { readAllRows, findRowByUrn };
