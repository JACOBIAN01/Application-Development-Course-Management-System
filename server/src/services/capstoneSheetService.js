const { readRange, updateRange, appendRow, getSheetId, insertColumnBefore, deleteColumn } = require("./googleSheetsClient");
const columnLetter = require("../utils/sheetColumns");
const AppError = require("../utils/AppError");
const escapeRegExp = require("../utils/escapeRegExp");
const computeDeFinal = require("../utils/computeDeFinal");
const CapstoneMark = require("../models/CapstoneMark");
const User = require("../models/User");
const Team = require("../models/Team");
const { ROLES, TEAM_STATUSES, MARK_SUBJECTS, DE_STACKS } = require("../constants");

// Same spreadsheet as the existing "Dash" tab (Group Project MasterSheet),
// 3 tabs added alongside it - one row per STUDENT (not per team, since
// marks are per-student), matched by URN - the same primary key used
// everywhere else in the app (Marks Portal, Viva, "Dash" itself).
const TAB_NAME = { [MARK_SUBJECTS.ASD]: "ASD", [MARK_SUBJECTS.ISD]: "ISD", [MARK_SUBJECTS.DE]: "DE" };
const ALL_TABS = Object.values(TAB_NAME);
// Every tab, fixed leading columns. GitHub Profile and Project Repo are
// informational/display only (mirrored from Team.members[].githubUsername
// and the team's primary Project.repository.url) - neither is read back
// on the sheet -> app pull, only URN is.
const BASE = { GROUP_NAME: 0, MEMBER_NAME: 1, URN: 2, GITHUB_PROFILE: 3, PROJECT_REPO: 4 };

// ASD/ISD: rubric criteria start right after the fixed columns, Final
// sits right after the last criterion, Remarks right after that.
const FLAT_RUBRIC_START = 5;
// DE: DB Stack column, then 3 sub-rubric blocks each ending in its own
// subtotal, then the overall computed Final, then Remarks.
const DE_STACK_COLUMN = 5;
const DE_RUBRIC_START = 6;

function requireSpreadsheetId() {
  const id = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!id) throw new AppError("The Group Project MasterSheet is not configured.", 500, "NOT_CONFIGURED");
  return id;
}

function norm(value) {
  return (value || "").trim().toLowerCase();
}

// Matches by URN - reads column C for every existing row. Appends a new
// row (leading 5 columns only; rubric/final/remarks cells stay blank
// until the next write) when no match exists yet.
async function findOrCreateStudentRow(spreadsheetId, tabName, { groupName, memberName, urn, githubUsername, projectRepoUrl }) {
  const rows = await readRange(spreadsheetId, `'${tabName}'!C2:C`);
  const index = rows.findIndex((row) => norm(row[0]) === norm(urn));
  if (index !== -1) return index + 2;

  await appendRow(spreadsheetId, `'${tabName}'!A:E`, [[groupName, memberName, urn, githubUsername || "", projectRepoUrl || ""]]);
  const refreshed = await readRange(spreadsheetId, `'${tabName}'!C2:C`);
  return refreshed.length + 1;
}

// Refreshes the 5 fixed leading columns every call (not just at row
// creation) - cheap, and keeps Member Name/GitHub/Project Repo correct if
// any of them change after the row already exists.
async function refreshLeadingColumns(spreadsheetId, tabName, rowNumber, { groupName, memberName, urn, githubUsername, projectRepoUrl }) {
  await updateRange(spreadsheetId, `'${tabName}'!A${rowNumber}:E${rowNumber}`, [
    [groupName, memberName, urn, githubUsername || "", projectRepoUrl || ""],
  ]);
}

// Refreshes only the 5 leading columns for one student across all 3
// tabs - never touches a rubric/final/remarks cell. Used when a
// student's GitHub username or the team's shared repo changes outside of
// a grading save, so these columns don't go stale until the next time
// someone grades them. If the student has no row yet in a tab (e.g. a
// newly formed team nobody has graded yet), this creates one with just
// the leading columns filled in - the same lazy-creation behavior
// mark-saving already has, just triggered earlier. Per-tab errors are
// caught individually so one bad tab doesn't stop the other two.
async function refreshStudentAcrossTabs({ team, member, urn, projectRepoUrl }) {
  for (const tabName of ALL_TABS) {
    try {
      const spreadsheetId = requireSpreadsheetId();
      const rowArgs = { groupName: team.groupName, memberName: member.name, urn, githubUsername: member.githubUsername, projectRepoUrl };
      const rowNumber = await findOrCreateStudentRow(spreadsheetId, tabName, rowArgs);
      await refreshLeadingColumns(spreadsheetId, tabName, rowNumber, rowArgs);
    } catch (error) {
      console.error(`Failed to refresh ${tabName} leading columns for URN ${urn}:`, error.message);
    }
  }
}

// Best-effort mirror - Mongo is already durable before this runs, so a
// Sheets failure here is logged and swallowed rather than failing the
// caller's real request (saving marks), same convention as
// teamRosterService's mirror helpers.
async function mirrorFlatSubjectMark({ subject, team, member, urn, projectRepoUrl, rubric, mark }) {
  try {
    const spreadsheetId = requireSpreadsheetId();
    const tabName = TAB_NAME[subject];
    const rowArgs = { groupName: team.groupName, memberName: member.name, urn, githubUsername: member.githubUsername, projectRepoUrl };
    const rowNumber = await findOrCreateStudentRow(spreadsheetId, tabName, rowArgs);
    await refreshLeadingColumns(spreadsheetId, tabName, rowNumber, rowArgs);

    for (let i = 0; i < rubric.length; i += 1) {
      const value = mark.components?.get(rubric[i].key);
      await updateRange(spreadsheetId, `'${tabName}'!${columnLetter(FLAT_RUBRIC_START + i)}${rowNumber}`, [[value ?? ""]]);
    }
    const finalColumn = FLAT_RUBRIC_START + rubric.length;
    await updateRange(spreadsheetId, `'${tabName}'!${columnLetter(finalColumn)}${rowNumber}`, [[mark.final ?? ""]]);
    await updateRange(spreadsheetId, `'${tabName}'!${columnLetter(finalColumn + 1)}${rowNumber}`, [[mark.remarks ?? ""]]);
  } catch (error) {
    console.error(`Failed to mirror ${subject} marks to sheet:`, error.message);
  }
}

// 3 sub-rubric blocks back-to-back, each ending in its own subtotal
// column, preceded by the DB Stack label column, followed by the overall
// computed Final and Remarks - column positions derive from the 3
// sub-rubrics' current lengths (Settings.deRubric.rdbms/orm/mongodb),
// same dynamic-layout approach as the flat tabs.
async function mirrorDeMark({ team, member, urn, projectRepoUrl, deRubrics, mark }) {
  try {
    const spreadsheetId = requireSpreadsheetId();
    const rowArgs = { groupName: team.groupName, memberName: member.name, urn, githubUsername: member.githubUsername, projectRepoUrl };
    const rowNumber = await findOrCreateStudentRow(spreadsheetId, "DE", rowArgs);
    await refreshLeadingColumns(spreadsheetId, "DE", rowNumber, rowArgs);

    await updateRange(spreadsheetId, `'DE'!${columnLetter(DE_STACK_COLUMN)}${rowNumber}`, [[(mark.deStacks || []).join(", ")]]);

    let col = DE_RUBRIC_START;
    for (const stack of Object.values(DE_STACKS)) {
      const stackRubric = deRubrics[stack] || [];
      for (const component of stackRubric) {
        const value = mark.deSubScores?.[stack]?.get(component.key);
        await updateRange(spreadsheetId, `'DE'!${columnLetter(col)}${rowNumber}`, [[value ?? ""]]);
        col += 1;
      }
      const subtotal = stackRubric.reduce((sum, c) => sum + (mark.deSubScores?.[stack]?.get(c.key) || 0), 0);
      await updateRange(spreadsheetId, `'DE'!${columnLetter(col)}${rowNumber}`, [[mark.deStacks?.includes(stack) ? subtotal : ""]]);
      col += 1;
    }
    await updateRange(spreadsheetId, `'DE'!${columnLetter(col)}${rowNumber}`, [[mark.final ?? ""]]);
    await updateRange(spreadsheetId, `'DE'!${columnLetter(col + 1)}${rowNumber}`, [[mark.remarks ?? ""]]);
  } catch (error) {
    console.error("Failed to mirror DE marks to sheet:", error.message);
  }
}

// Structure changes propagate failures (not best-effort) - mirrors
// teamRosterService.addRubricComponent/removeRubricComponent's sheet-side
// half exactly, just parametrized by tab/subject.
async function insertRubricColumn(subject, insertAtIndex, label) {
  const spreadsheetId = requireSpreadsheetId();
  const tabName = TAB_NAME[subject];
  const sheetId = await getSheetId(spreadsheetId, tabName);
  if (sheetId !== null) {
    await insertColumnBefore(spreadsheetId, sheetId, insertAtIndex);
    if (label) {
      await updateRange(spreadsheetId, `'${tabName}'!${columnLetter(insertAtIndex)}1`, [[label]]);
    }
  }
}
async function deleteRubricColumn(subject, columnIndex) {
  const spreadsheetId = requireSpreadsheetId();
  const tabName = TAB_NAME[subject];
  const sheetId = await getSheetId(spreadsheetId, tabName);
  if (sheetId !== null) await deleteColumn(spreadsheetId, sheetId, columnIndex);
}

// Blank-tolerant cell parses.
function parseMarkCell(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function parseTextCell(value) {
  const trimmed = (value || "").trim();
  return trimmed === "" ? null : trimmed;
}

// Case-insensitive URN lookup, same regex pattern teamRosterService.syncOneRow
// already uses, then resolves the student's currently active team. Used by
// the sheet -> app pull (syncCapstoneMarksFromSheet), where every row is
// isolated to its own try/catch so one bad/unmatched URN doesn't abort the
// whole sync.
async function resolveTeamAndStudentByUrn(urn) {
  const student = await User.findOne({
    urn: { $regex: new RegExp(`^${escapeRegExp(urn)}$`, "i") },
    role: ROLES.STUDENT,
  });
  if (!student) {
    throw new AppError(`No student found with URN '${urn}'.`, 404);
  }

  const team = await Team.findOne({ "members.student": student._id, status: TEAM_STATUSES.ACTIVE });
  if (!team) {
    throw new AppError(`Student with URN '${urn}' does not belong to an active team.`, 404);
  }

  return { team, student };
}

// Sheet -> App pull, manual/admin-triggered (called by the "Sync
// Capstone Marks" action). Non-blank-wins: only cells with an actual
// value overwrite the corresponding CapstoneMark field - a blank cell
// never erases an already-saved app value, matching
// teamRosterService.applyMarksIfNonBlank's existing rule exactly. Each
// row is matched to a (team, student) pair by URN; a URN with no
// matching student, or a student with no active team, is skipped and
// reported as a per-row error (mirrors syncTeamsFromSheet's
// per-item-isolated-error pattern) rather than aborting the whole sync.
async function syncCapstoneMarksFromSheet(capstoneRubrics) {
  const spreadsheetId = requireSpreadsheetId();
  const errors = [];
  let rowsProcessed = 0;

  for (const subject of [MARK_SUBJECTS.ASD, MARK_SUBJECTS.ISD]) {
    const tabName = TAB_NAME[subject];
    const rubric = capstoneRubrics[subject];
    const finalColumn = FLAT_RUBRIC_START + rubric.length;
    const remarksColumn = finalColumn + 1;
    const rows = await readRange(spreadsheetId, `'${tabName}'!A2:${columnLetter(remarksColumn)}`);

    for (const row of rows) {
      const urn = (row[BASE.URN] || "").trim();
      if (!urn) continue;
      rowsProcessed += 1;
      try {
        const { team, student } = await resolveTeamAndStudentByUrn(urn);
        const update = {};
        rubric.forEach((component, i) => {
          const value = parseMarkCell(row[FLAT_RUBRIC_START + i]);
          if (value !== null) update[`components.${component.key}`] = value;
        });
        const finalValue = parseMarkCell(row[finalColumn]);
        if (finalValue !== null) update.final = finalValue;
        const remarksValue = parseTextCell(row[remarksColumn]);
        if (remarksValue !== null) update.remarks = remarksValue;
        if (Object.keys(update).length > 0) {
          await CapstoneMark.findOneAndUpdate(
            { team: team._id, student: student._id, subject },
            { $set: update, $setOnInsert: { team: team._id, student: student._id, subject } },
            { upsert: true, setDefaultsOnInsert: true }
          );
        }
      } catch (error) {
        errors.push({ tab: tabName, urn, message: error.message });
      }
    }
  }

  // DE: parse the DB Stack column (case-insensitive, comma-separated,
  // unrecognized tokens ignored rather than rejected - a teacher might
  // type "SQL" instead of "RDBMS"; best-effort tolerance, not a hard
  // validation boundary, since this is staff-typed free text) plus the 3
  // sub-rubric blocks and remarks, then always recompute `final` from the
  // merged result and push it back if the sheet's own Final cell disagreed.
  const deTotalColumns = Object.values(DE_STACKS).reduce((sum, s) => sum + (capstoneRubrics.de[s]?.length || 0) + 1, 0);
  const deFinalColumn = DE_RUBRIC_START + deTotalColumns;
  const deRemarksColumn = deFinalColumn + 1;
  const deRows = await readRange(spreadsheetId, `'DE'!A2:${columnLetter(deRemarksColumn)}`);

  for (const row of deRows) {
    const urn = (row[BASE.URN] || "").trim();
    if (!urn) continue;
    rowsProcessed += 1;
    try {
      const { team, student } = await resolveTeamAndStudentByUrn(urn);
      const stackTokens = (row[DE_STACK_COLUMN] || "").split(",").map((t) => t.trim().toLowerCase());
      const deStacks = Object.values(DE_STACKS).filter((s) => stackTokens.includes(s));

      const update = {};
      if (deStacks.length > 0) update.deStacks = deStacks;
      const remarksValue = parseTextCell(row[deRemarksColumn]);
      if (remarksValue !== null) update.remarks = remarksValue;

      let col = DE_RUBRIC_START;
      for (const stack of Object.values(DE_STACKS)) {
        const stackRubric = capstoneRubrics.de[stack] || [];
        stackRubric.forEach((component) => {
          const value = parseMarkCell(row[col]);
          if (value !== null) update[`deSubScores.${stack}.${component.key}`] = value;
          col += 1;
        });
        col += 1; // skip the subtotal cell - always derived, never read back
      }

      let mark = await CapstoneMark.findOneAndUpdate(
        { team: team._id, student: student._id, subject: MARK_SUBJECTS.DE },
        { $set: update, $setOnInsert: { team: team._id, student: student._id, subject: MARK_SUBJECTS.DE } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      const final = computeDeFinal(mark.deStacks, mark.deSubScores);
      if (final !== mark.final) {
        mark = await CapstoneMark.findOneAndUpdate({ _id: mark._id }, { $set: { final } }, { new: true });
        const memberEntry = team.members.find((m) => String(m.student) === String(student._id));
        await mirrorDeMark({
          team,
          member: { name: row[BASE.MEMBER_NAME] || "", githubUsername: memberEntry?.githubUsername || null },
          urn,
          projectRepoUrl: row[BASE.PROJECT_REPO] || null,
          deRubrics: capstoneRubrics.de,
          mark,
        }); // push the corrected Final straight back
      }
    } catch (error) {
      errors.push({ tab: "DE", urn, message: error.message });
    }
  }

  return { rowsProcessed, errors };
}

module.exports = {
  mirrorFlatSubjectMark,
  mirrorDeMark,
  refreshStudentAcrossTabs,
  insertRubricColumn,
  deleteRubricColumn,
  syncCapstoneMarksFromSheet,
  // Exported so settingsService can compute the column index to
  // insert/delete when a rubric criterion is added/removed, without
  // duplicating these tab-layout constants in a second file.
  FLAT_RUBRIC_START,
  DE_RUBRIC_START,
};
