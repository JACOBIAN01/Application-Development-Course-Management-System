const { batchReadRanges } = require("./googleSheetsClient");
const { findRowByUrn } = require("./rosterSheetRows");
const { getSpreadsheetId } = require("../config/sheetsConfig");
const AppError = require("../utils/AppError");
const parseMarkCell = require("../utils/parseMarkCell");

// Component-wise marks and remarks for the individual projects, read from
// the Terminal / Desktop / Mobile tabs of each campus's Marks Portal sheet
// (those tabs copy the per-project master sheets via IMPORTRANGE).
// Read-only. The /5 mark itself still comes from Sheet1 (marksPortalService).
const ENV_PREFIX = "GOOGLE_SHEETS_MARKS_PORTAL_ID";

// `componentMax` is the most each rubric component can score. The headers
// don't always say it (Terminal's don't), so it's fixed here per tab.
const TABS = [
  { key: "terminalProject", tab: "Terminal", componentMax: 20 },
  { key: "desktopProject", tab: "Desktop", componentMax: 10 },
  { key: "mobileProject", tab: "Mobile", componentMax: 10 },
];

// Columns are found by header text, so adding or moving a column in the
// sheet doesn't break this. Components are every column between the repo
// link and the "Total Marks" column.
const URN_COLUMN = 0;
const REPO_COLUMN = 3;
const HEADER = {
  total: /^total marks/i,
  studentRemarks: /^remarks \(for students\)/i,
  staffRemarks: /^remarks$/i,
};

// Same 2-minute cache as majorProjectMarksService, for the same reason:
// every Marks Portal load needs these tabs and the read quota is shared.
const CACHE_TTL_MS = 2 * 60 * 1000;
const cache = new Map();

function clearCache() {
  cache.clear();
}

function text(value) {
  const trimmed = String(value ?? "").trim();
  return trimmed || null;
}

function findColumn(header, pattern) {
  const index = header.findIndex((cell) => pattern.test(String(cell ?? "").trim()));
  return index === -1 ? null : index;
}

function parseTab(config, values) {
  const [header = [], ...rows] = values;
  const totalColumn = findColumn(header, HEADER.total);
  if (totalColumn === null || totalColumn <= REPO_COLUMN + 1) {
    return null; // tab not set up yet (e.g. Mobile before grading starts)
  }
  const componentColumns = [];
  for (let column = REPO_COLUMN + 1; column < totalColumn; column += 1) {
    componentColumns.push({ column, label: text(header[column]) || `Component ${componentColumns.length + 1}` });
  }
  return {
    config,
    componentColumns,
    totalColumn,
    studentRemarksColumn: findColumn(header, HEADER.studentRemarks),
    staffRemarksColumn: findColumn(header, HEADER.staffRemarks),
    rows: rows.map((row, index) => ({ row, rowNumber: index + 2 })),
  };
}

function loadTabs(spreadsheetId) {
  const entry = cache.get(spreadsheetId);
  if (entry && Date.now() - entry.at < CACHE_TTL_MS) {
    return entry.promise;
  }
  const promise = batchReadRanges(
    spreadsheetId,
    TABS.map((config) => `'${config.tab}'!A1:Z`)
  )
    .then((tabValues) => TABS.map((config, i) => parseTab(config, tabValues[i])))
    .catch((error) => {
      cache.delete(spreadsheetId); // never keep a failed read
      throw error;
    });
  cache.set(spreadsheetId, { at: Date.now(), promise });
  return promise;
}

function buildBreakdown(parsed, row, includeStaffRemarks) {
  const components = parsed.componentColumns.map(({ column, label }) => ({
    label,
    max: parsed.config.componentMax,
    score: parseMarkCell(row[column]),
  }));
  if (components.every((component) => component.score === null)) {
    return null; // listed in the tab but not graded yet
  }
  const breakdown = {
    repo: text(row[REPO_COLUMN]),
    components,
    total: parseMarkCell(row[parsed.totalColumn]),
    totalMax: parsed.config.componentMax * components.length,
    // Students only ever see the column written for them; the reviewer's
    // own remarks can carry internal notes (e.g. about other students).
    remarks: parsed.studentRemarksColumn === null ? null : text(row[parsed.studentRemarksColumn]),
  };
  if (includeStaffRemarks) {
    breakdown.staffRemarks = parsed.staffRemarksColumn === null ? null : text(row[parsed.staffRemarksColumn]);
  }
  return breakdown;
}

// Returns { terminalProject, desktopProject, mobileProject }, each null when
// there's nothing graded for this student. A missing campus sheet, URN or
// tab is not an error; a Sheets failure is a 502.
async function getProjectBreakdowns(urn, campusName, { includeStaffRemarks = false } = {}) {
  const empty = Object.fromEntries(TABS.map((config) => [config.key, null]));
  const spreadsheetId = getSpreadsheetId(ENV_PREFIX, campusName);
  if (!urn || !spreadsheetId) {
    return empty;
  }

  let tabs;
  try {
    tabs = await loadTabs(spreadsheetId);
  } catch (error) {
    // A campus sheet without these tabs yet (e.g. RU) is "nothing published",
    // not a failure - Sheets reports an unknown tab as a 400 range error.
    if (/Unable to parse range/i.test(error?.message || "")) {
      return empty;
    }
    console.error("Project breakdowns: Google Sheets read failed:", error.message);
    throw new AppError("Unable to load project feedback right now. Please try again.", 502);
  }

  const result = { ...empty };
  for (const parsed of tabs) {
    if (!parsed) continue;
    const match = findRowByUrn(parsed.rows, urn, URN_COLUMN);
    result[parsed.config.key] = match ? buildBreakdown(parsed, match.row, includeStaffRemarks) : null;
  }
  return result;
}

module.exports = { getProjectBreakdowns, clearCache };
