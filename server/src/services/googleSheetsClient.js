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

// Google enforces separate per-minute quotas for reads and writes. Every
// call funnels through one of these two queues, which release one call
// every `intervalMs` regardless of how many arrive at once - this is what
// actually keeps us under quota during a burst (several registrations at
// once, a backfill script, etc.), rather than reacting after the fact.
class RateLimiter {
  constructor(maxPerMinute) {
    this.intervalMs = 60000 / maxPerMinute;
    this.queue = [];
    this.draining = false;
  }

  schedule(fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this._startDraining();
    });
  }

  _startDraining() {
    if (this.draining) {
      return;
    }
    this.draining = true;
    this._runNext();
  }

  _runNext() {
    const job = this.queue.shift();
    if (!job) {
      this.draining = false;
      return;
    }

    Promise.resolve()
      .then(job.fn)
      .then(job.resolve, job.reject)
      .finally(() => {
        setTimeout(() => this._runNext(), this.intervalMs);
      });
  }
}

// Conservative relative to Google's default 60/minute-per-user quota,
// leaving headroom for anything else sharing it (manual sheet edits,
// Apps Script triggers).
const MAX_READS_PER_MINUTE = 50;
const MAX_WRITES_PER_MINUTE = 50;

const readLimiter = new RateLimiter(MAX_READS_PER_MINUTE);
const writeLimiter = new RateLimiter(MAX_WRITES_PER_MINUTE);

const RETRY_MAX_ATTEMPTS = 4;
const RETRY_BASE_DELAY_MS = 1000;

function isRetryableError(error) {
  const status = error?.code || error?.response?.status;
  return status === 429 || status === 503 || /quota exceeded/i.test(error?.message || "");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Throttling (the rate limiters above) keeps us under quota in the common
// case; this catches what still slips through (e.g. quota shared with
// something outside our own limiters, like a manual edit or an Apps
// Script trigger) rather than failing on the first transient error.
async function withRetry(fn) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (!isRetryableError(error) || attempt >= RETRY_MAX_ATTEMPTS) {
        throw error;
      }
      const delay = RETRY_BASE_DELAY_MS * 2 ** (attempt - 1) + Math.random() * 250;
      await sleep(delay);
    }
  }
}

async function readRange(spreadsheetId, range) {
  return readLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      const response = await sheets.spreadsheets.values.get({ spreadsheetId, range });
      return response.data.values || [];
    })
  );
}

// Several ranges of one spreadsheet in a single read (one quota unit),
// returned in the same order as `ranges`.
async function batchReadRanges(spreadsheetId, ranges) {
  return readLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      const response = await sheets.spreadsheets.values.batchGet({ spreadsheetId, ranges });
      return (response.data.valueRanges || []).map((valueRange) => valueRange.values || []);
    })
  );
}

async function updateRange(spreadsheetId, range, values) {
  return writeLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: "RAW",
        requestBody: { values },
      });
    })
  );
}

// Appends after the last row with data in the range, rather than
// overwriting a specific row - used for adding a brand-new roster row
// where the target row number isn't known in advance.
async function appendRow(spreadsheetId, range, values) {
  return writeLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range,
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values },
      });
    })
  );
}

// Blanks out cells in the given range without deleting the row/shifting
// anything below it - the safe way to "remove" a specific row's data
// (used by admin cleanup actions) without the risk of a real row
// deletion shifting other rows' indexes out from under a concurrent read.
async function clearRange(spreadsheetId, range) {
  return writeLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      await sheets.spreadsheets.values.clear({ spreadsheetId, range });
    })
  );
}

// Resolves a sheet tab's numeric id (gid) - needed by the column
// insert/delete calls below, which operate on a sheet by gid, not by
// name. One read-quota call, same rate-limiting/retry as everything else.
async function getSheetId(spreadsheetId, sheetName) {
  return readLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      const response = await sheets.spreadsheets.get({ spreadsheetId });
      const sheet = response.data.sheets.find((s) => s.properties.title === sheetName);
      return sheet ? sheet.properties.sheetId : null;
    })
  );
}

// Inserts one blank column at `columnIndex` (0-based), shifting that
// column and everything after it one place to the right - used to add a
// rubric component's column immediately before "Final Marks".
async function insertColumnBefore(spreadsheetId, sheetId, columnIndex) {
  return writeLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              insertDimension: {
                range: { sheetId, dimension: "COLUMNS", startIndex: columnIndex, endIndex: columnIndex + 1 },
                inheritFromBefore: false,
              },
            },
          ],
        },
      });
    })
  );
}

// Deletes the column at `columnIndex` (0-based) entirely, shifting
// everything after it one place to the left - used to remove a rubric
// component's column.
async function deleteColumn(spreadsheetId, sheetId, columnIndex) {
  return writeLimiter.schedule(() =>
    withRetry(async () => {
      const sheets = getSheetsClient();
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              deleteDimension: {
                range: { sheetId, dimension: "COLUMNS", startIndex: columnIndex, endIndex: columnIndex + 1 },
              },
            },
          ],
        },
      });
    })
  );
}

module.exports = { readRange, batchReadRanges, updateRange, appendRow, clearRange, getSheetId, insertColumnBefore, deleteColumn };
