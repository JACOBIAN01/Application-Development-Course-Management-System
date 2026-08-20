const { google } = require("googleapis");

let sheetsClient = null;

function getSheetsClient() {
  if (sheetsClient) {
    return sheetsClient;
  }

  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SHEETS_CLIENT_EMAIL,
    key: process.env.GOOGLE_SHEETS_PRIVATE_KEY,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  sheetsClient = google.sheets({ version: "v4", auth });
  return sheetsClient;
}

async function readRange(spreadsheetId, range) {
  const sheets = getSheetsClient();
  const response = await sheets.spreadsheets.values.get({ spreadsheetId, range });
  return response.data.values || [];
}

async function updateRange(spreadsheetId, range, values) {
  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: "RAW",
    requestBody: { values },
  });
}

// Appends after the last row with data in the range, rather than
// overwriting a specific row - used for adding a brand-new roster row
// where the target row number isn't known in advance.
async function appendRow(spreadsheetId, range, values) {
  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values },
  });
}

// Blanks out cells in the given range without deleting the row/shifting
// anything below it - the safe way to "remove" a specific row's data
// (used by admin cleanup actions) without the risk of a real row
// deletion shifting other rows' indexes out from under a concurrent read.
async function clearRange(spreadsheetId, range) {
  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.clear({ spreadsheetId, range });
}

module.exports = { readRange, updateRange, appendRow, clearRange };
