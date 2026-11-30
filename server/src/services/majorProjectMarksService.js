const { readRange, batchReadRanges } = require("./googleSheetsClient");
const { findRowByUrn } = require("./rosterSheetRows");
const AppError = require("../utils/AppError");
const parseMarkCell = require("../utils/parseMarkCell");

// Major Project (capstone) marks, out of 100 and weighted to 15:
// consistency /30 (individual) + project /30 (team mark, unless the instructor
// set a different one for a member) + video /40 (individual).
// Read-only - teachers enter everything directly in these sheets.
//
// Evaluation workbook (GOOGLE_SHEETS_MAJOR_EVAL_ID): rows 1-4 are a title,
// a note and the header, so data starts at row 5 on every tab used here.
const EVAL_ENV = "GOOGLE_SHEETS_MAJOR_EVAL_ID";
const EVAL_RANGES = ["'Evaluation'!A5:O", "'Consistency Detail'!A5:Q", "'Project Breakdown'!A5:R"];
const EVALUATION = { TEAM_ID: 0, URN: 2, CONSISTENCY: 5, PROJECT: 6, CONSISTENCY_REMARKS: 11, PROJECT_REMARKS: 12 };
const CONSISTENCY_DETAIL = { URN: 1, COMMITS: 5, ACTIVE_DAYS: 6, DATE_CASE: 12 };
// Only the columns highlighted green in the sheet (meant for students).
const PROJECT = {
  TEAM_ID: 0,
  REPO: 1,
  DESCRIPTION: 2,
  TECH_STACK: 3,
  TOTAL: 10,
  REMARKS: 11,
  COMBINED_FEEDBACK: 17,
};
const PROJECT_CRITERIA = [
  { label: "Core Functionality", max: 10, scoreColumn: 5, feedbackColumn: 12 },
  { label: "End-to-End Integration", max: 8, scoreColumn: 6, feedbackColumn: 13 },
  { label: "Code Quality & Structure", max: 6, scoreColumn: 7, feedbackColumn: 14 },
  { label: "Completeness & Stability", max: 4, scoreColumn: 8, feedbackColumn: 15 },
  { label: "Documentation & Setup", max: 2, scoreColumn: 9, feedbackColumn: 16 },
];
// The "Date case" value the sheet uses for commits with hand-typed timestamps.
const BACK_DATED_CASE = "typed dates";

// Each student recorded one video, in exactly one of these two sheets.
// Column K ("Remarks") is internal grader notes and is never read.
const VIDEO_SOURCES = [
  { label: "AD", envVar: "GOOGLE_SHEETS_AD_VIDEO_ID" },
  { label: "ISD Online", envVar: "GOOGLE_SHEETS_ISD_VIDEO_ID" },
];
const VIDEO_RANGE = "'Grades'!A2:J";
const VIDEO = { URN: 0, FIRST_QUESTION: 2, TOTAL: 7, QUESTION_FEEDBACK: 8, DETAILED_FEEDBACK: 9 };
const VIDEO_QUESTION_COUNT = 5;
const VIDEO_QUESTION_MAX = 8;

// Every student's page load needs all three sheets, and the shared read
// quota is 50/minute, so parsed sheets are kept briefly instead of being
// re-read per request. Edits in the sheets still show up within this window.
const CACHE_TTL_MS = 2 * 60 * 1000;
const cache = new Map();

function cached(key, load) {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.at < CACHE_TTL_MS) {
    return entry.promise;
  }
  const promise = load().catch((error) => {
    cache.delete(key); // never keep a failed read
    throw error;
  });
  cache.set(key, { at: Date.now(), promise });
  return promise;
}

function clearCache() {
  cache.clear();
}

function toRows(values) {
  return values.map((row, index) => ({ row, rowNumber: index + 5 }));
}

function text(value) {
  const trimmed = String(value ?? "").trim();
  return trimmed || null;
}

function loadEvaluationWorkbook(spreadsheetId) {
  return cached(`eval:${spreadsheetId}`, async () => {
    const [evaluation, consistencyDetail, projectBreakdown] = await batchReadRanges(spreadsheetId, EVAL_RANGES);
    return {
      evaluation: toRows(evaluation),
      consistencyDetail: toRows(consistencyDetail),
      projectBreakdown: toRows(projectBreakdown),
    };
  });
}

function loadVideoSheet(spreadsheetId) {
  return cached(`video:${spreadsheetId}`, async () => {
    const values = await readRange(spreadsheetId, VIDEO_RANGE);
    return values.map((row, index) => ({ row, rowNumber: index + 2 }));
  });
}

function buildConsistency(evaluationRow, detailRow) {
  if (!evaluationRow) {
    return null;
  }
  return {
    mark: parseMarkCell(evaluationRow[EVALUATION.CONSISTENCY]),
    remarks: text(evaluationRow[EVALUATION.CONSISTENCY_REMARKS]),
    commits: detailRow ? parseMarkCell(detailRow[CONSISTENCY_DETAIL.COMMITS]) : null,
    activeDays: detailRow ? parseMarkCell(detailRow[CONSISTENCY_DETAIL.ACTIVE_DAYS]) : null,
    backDated: detailRow
      ? String(detailRow[CONSISTENCY_DETAIL.DATE_CASE] ?? "").trim().toLowerCase() === BACK_DATED_CASE
      : null,
  };
}

// The student's own project mark is the one on the Evaluation tab: it normally
// repeats the team total, but the instructor can override it for one member
// (e.g. 0 for someone who did not contribute). An overridden student gets
// their own remarks too, since the team's describe work that isn't theirs.
function buildProject(projectRow, evaluationRow) {
  if (!projectRow) {
    return null;
  }
  const teamTotal = parseMarkCell(projectRow[PROJECT.TOTAL]);
  const total = parseMarkCell(evaluationRow[EVALUATION.PROJECT]) ?? teamTotal;
  const teamRemarks = text(projectRow[PROJECT.REMARKS]);
  const remarks = total === teamTotal ? teamRemarks : text(evaluationRow[EVALUATION.PROJECT_REMARKS]);
  return {
    teamId: text(projectRow[PROJECT.TEAM_ID]),
    repo: text(projectRow[PROJECT.REPO]),
    description: text(projectRow[PROJECT.DESCRIPTION]),
    techStack: text(projectRow[PROJECT.TECH_STACK]),
    criteria: PROJECT_CRITERIA.map((criterion) => ({
      label: criterion.label,
      max: criterion.max,
      score: parseMarkCell(projectRow[criterion.scoreColumn]),
      feedback: text(projectRow[criterion.feedbackColumn]),
    })),
    teamTotal,
    total,
    remarks,
    combinedFeedback: text(projectRow[PROJECT.COMBINED_FEEDBACK]),
  };
}

function buildVideo(source, row) {
  return {
    source,
    questions: Array.from({ length: VIDEO_QUESTION_COUNT }, (_, i) => ({
      label: `Q${i + 1}`,
      max: VIDEO_QUESTION_MAX,
      score: parseMarkCell(row[VIDEO.FIRST_QUESTION + i]),
    })),
    total: parseMarkCell(row[VIDEO.TOTAL]),
    questionFeedback: text(row[VIDEO.QUESTION_FEEDBACK]),
    detailedFeedback: text(row[VIDEO.DETAILED_FEEDBACK]),
  };
}

async function findVideo(urn) {
  for (const source of VIDEO_SOURCES) {
    const spreadsheetId = process.env[source.envVar];
    if (!spreadsheetId) {
      continue;
    }
    const rows = await loadVideoSheet(spreadsheetId);
    const match = findRowByUrn(rows, urn, VIDEO.URN);
    if (match) {
      return buildVideo(source.label, match.row);
    }
  }
  return null;
}

// 100-point total only once all three parts are graded; /15 is the weighted
// value that counts towards the course total.
function computeTotals(consistency, project, video) {
  const parts = [consistency?.mark, project?.total, video?.total];
  if (parts.some((value) => value === null || value === undefined)) {
    return { total100: null, total15: null };
  }
  const total100 = parts.reduce((sum, value) => sum + value, 0);
  return { total100, total15: Math.round(total100 * 15) / 100 };
}

const EMPTY = { total100: null, total15: null, consistency: null, project: null, video: null };

// A student not yet in these sheets (or with no URN) simply has nothing
// published - "Grading in progress" is a display concern, not an error.
async function getMajorProjectMarks(urn) {
  const evalSpreadsheetId = process.env[EVAL_ENV];
  if (!urn || !evalSpreadsheetId) {
    return EMPTY;
  }

  try {
    const workbook = await loadEvaluationWorkbook(evalSpreadsheetId);
    const evaluationRow = findRowByUrn(workbook.evaluation, urn, EVALUATION.URN)?.row || null;
    const detailRow = findRowByUrn(workbook.consistencyDetail, urn, CONSISTENCY_DETAIL.URN)?.row || null;

    const teamId = text(evaluationRow?.[EVALUATION.TEAM_ID]);
    const projectRow = teamId
      ? workbook.projectBreakdown.find(({ row }) => text(row[PROJECT.TEAM_ID]) === teamId)?.row || null
      : null;

    const consistency = buildConsistency(evaluationRow, detailRow);
    const project = buildProject(projectRow, evaluationRow);
    const video = await findVideo(urn);

    return { ...computeTotals(consistency, project, video), consistency, project, video };
  } catch (error) {
    console.error("Major Project marks: Google Sheets read failed:", error.message);
    throw new AppError("Unable to load Major Project marks right now. Please try again.", 502);
  }
}

module.exports = { getMajorProjectMarks, clearCache };
