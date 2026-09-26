const { readRange } = require("./googleSheetsClient");

// Shared by marksPortalService and vivaService: both sheets are one row
// per student, matched by a URN column - this is the read-all-rows +
// find-by-URN pair every one of their write helpers builds on.
async function readAllRows(spreadsheetId, dataRange) {
  const rows = await readRange(spreadsheetId, dataRange);
  return rows.map((row, index) => ({ row, rowNumber: index + 2 }));
}

function findRowByUrn(rows, urn, urnColumnIndex) {
  return rows.find(({ row }) => row[urnColumnIndex] === urn) || null;
}

module.exports = { readAllRows, findRowByUrn };
