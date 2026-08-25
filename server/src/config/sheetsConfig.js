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

module.exports = { getSpreadsheetId };
