export const INDIVIDUAL_PROJECT_MARK_ROWS = [
  { key: "majorProject", label: "Major Project", max: 15 },
  { key: "terminalProject", label: "Terminal Application", max: 5 },
  { key: "desktopProject", label: "Desktop Application", max: 5 },
  { key: "mobileProject", label: "Mobile Application", max: 5 },
  { key: "contest", label: "Contest", max: 10 },
];

export const TEAM_PROJECT_MARK_ROWS = [
  { key: "isd", label: "Major Project", max: 15 }, // ISD subject score, shown to students as their group Major Project
  { key: "de", label: "DE", max: 100, pendingLabel: "Grading in progress" },
  { key: "asd", label: "ASD", max: null, pendingLabel: "Grading in progress" }, // no fixed total in the source rubric — admin sets maxMarks per criterion; shown unbounded, excluded from the grand total
  { key: "terminalProject", label: "Terminal Application", max: 5 },
  { key: "desktopProject", label: "Desktop Application", max: 5 },
  { key: "mobileProject", label: "Mobile Application", max: 5 },
  { key: "contest", label: "Contest", max: 10 },
];

export const VIVA_MARK_ROWS = [{ key: "viva", label: "Viva", max: 10 }];

// `pendingLabel` lets a row replace "Not Evaluated" while its grading is
// still underway (DE, ASD).
export function formatMark(mark, pendingLabel = "Not Evaluated") {
  return mark === null || mark === undefined ? pendingLabel : mark;
}

// Total possible marks for a given project row set (skips rows with
// max: null, such as ASD, which has no fixed total in the source rubric).
export function grandTotalMax(projectRows) {
  return [...projectRows, ...VIVA_MARK_ROWS].reduce((sum, row) => sum + (row.max ?? 0), 0);
}

// null until every scored project mark and every viva mark has been entered -
// matches the "Not Evaluated" semantics shown per-row on the Marks Portal.
export function computeGrandTotal(marks, viva, projectRows) {
  if (!marks || !viva) {
    return null;
  }
  const scored = projectRows.filter((row) => row.max !== null);
  const values = [...scored.map((row) => marks[row.key]), ...VIVA_MARK_ROWS.map((row) => viva[row.key])];
  const allEvaluated = values.every((value) => value !== null && value !== undefined);
  return allEvaluated ? values.reduce((sum, value) => sum + value, 0) : null;
}
