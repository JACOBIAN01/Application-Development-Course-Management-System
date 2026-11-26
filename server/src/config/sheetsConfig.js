// Each external roster sheet (Marks Portal, Viva Marks) is split one-per-campus.
// A campus's sheet id lives in an env var named `${envPrefix}_${CAMPUS_NAME}`,
// e.g. GOOGLE_SHEETS_MARKS_PORTAL_ID_ADYPU - no hardcoded campus list, so a new
// campus just needs its own env var, nothing here changes.
function getSpreadsheetId(envPrefix, campusName) {
  if (!campusName) {
    return null;
  }
  return process.env[`${envPrefix}_${campusName.toUpperCase()}`] || null;
}

// Single inventory of every Google Sheet the app integrates with, used by
// settingsService.getGoogleSheetsDirectory to build the admin "Google
// Sheets" tab. Adding a new sheet integration means adding one entry here
// - nothing else needs to change.
const SHEET_DEFINITIONS = [
  { label: "Problem Statements", scope: "global", envVar: "GOOGLE_SHEETS_PROBLEM_STATEMENTS_ID" },
  { label: "Group Project MasterSheet (Dash / ASD / ISD / DE)", scope: "global", envVar: "GOOGLE_SHEETS_GROUP_PROJECT_ID" },
  // Covers Major, Terminal, Desktop, and Mobile Application repo links +
  // marks - all 4 project types are columns in this one per-campus sheet.
  { label: "Marks Portal (Major/Terminal/Desktop/Mobile)", scope: "campus", envPrefix: "GOOGLE_SHEETS_MARKS_PORTAL_ID" },
  { label: "Viva Marks", scope: "campus", envPrefix: "GOOGLE_SHEETS_VIVA_MARKS_ID" },
  // Major Project (capstone) evaluation: consistency + project + video.
  { label: "Major Project Evaluation (Capstone_Evaluation_FINAL)", scope: "global", envVar: "GOOGLE_SHEETS_MAJOR_EVAL_ID" },
  { label: "Major Project Video Grades - AD", scope: "global", envVar: "GOOGLE_SHEETS_AD_VIDEO_ID" },
  { label: "Major Project Video Grades - ISD Online", scope: "global", envVar: "GOOGLE_SHEETS_ISD_VIDEO_ID" },
];

function buildSheetUrl(spreadsheetId) {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

module.exports = { getSpreadsheetId, SHEET_DEFINITIONS, buildSheetUrl };
