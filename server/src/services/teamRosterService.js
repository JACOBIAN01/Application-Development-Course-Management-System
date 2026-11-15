const mongoose = require("mongoose");
const Team = require("../models/Team");
const Project = require("../models/Project");
const User = require("../models/User");
const AppError = require("../utils/AppError");
const escapeRegExp = require("../utils/escapeRegExp");
const columnLetter = require("../utils/sheetColumns");
const { ROLES, PROJECT_TYPES, TEAM_STATUSES, MAJOR_PROJECT_MODES } = require("../constants");
const settingsService = require("./settingsService");
const { readRange, updateRange } = require("./googleSheetsClient");
const commitSyncService = require("./commitSyncService");

// Must match the actual tab name in the Group Project MasterSheet.
const SHEET_NAME = "Dash";

// Fixed columns (0-indexed) - see docs/product-requirements.md for the
// full layout/direction table.
const COLUMN = {
  GROUP_NAME: 0,
  MEMBER_NAME: [1, 4, 7],
  MEMBER_URN: [2, 5, 8],
  MEMBER_GITHUB: [3, 6, 9],
  PROJECT_REPO: 10,
};

function requireSpreadsheetId() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!spreadsheetId) {
    throw new AppError("The Group Project MasterSheet is not configured.", 500, "NOT_CONFIGURED");
  }
  return spreadsheetId;
}

async function findRowNumberByGroupName(spreadsheetId, groupName) {
  const rows = await readRange(spreadsheetId, `'${SHEET_NAME}'!A2:A`);
  const index = rows.findIndex((row) => (row[0] || "").trim() === groupName);
  return index === -1 ? null : index + 2;
}

// A campus with no min/max override has an exact required size (teamSize
// itself, both ends). One with an override accepts any count in
// [min, max]. Defensively normalized in case two separate partial admin
// updates left an inverted stored range (min > max) - see
// settingsService.updateMajorProjectConfig, which only cross-validates
// the fields present in a single update call, not the full stored state.
function resolveTeamSizeRange(config) {
  const min = config.minTeamSize ?? config.teamSize;
  const max = config.maxTeamSize ?? config.teamSize;
  return { min: Math.min(min, max), max: Math.max(min, max) };
}

async function syncOneRow({ row, rowNumber, groupName }) {
  // The sheet always has 3 member column groups, but a campus's
  // configured `teamSize` (admin-set, defaults to 3 - see
  // settingsService.resolveMajorProjectConfigForCampus) may require fewer
  // of them to actually be filled in. Blank slots beyond that are simply
  // unused; a row's filled-slot count must fall within the campus's
  // configured range (exactly `teamSize` when no min/max override is set
  // - see resolveTeamSizeRange).
  const allSlots = [0, 1, 2].map((i) => ({
    name: (row[COLUMN.MEMBER_NAME[i]] || "").trim(),
    urn: (row[COLUMN.MEMBER_URN[i]] || "").trim(),
    githubUsername: (row[COLUMN.MEMBER_GITHUB[i]] || "").trim() || null,
  }));
  const memberInputs = allSlots.filter((slot) => slot.urn);

  if (memberInputs.length === 0) {
    throw new AppError(`Row ${rowNumber} ('${groupName}'): no members found - at least one URN is required.`, 400);
  }

  // Case-insensitive: the sheet's URN casing (typed by staff) and a
  // student's stored URN (self-entered at signup) commonly disagree on
  // case even though they identify the same person - URN is otherwise a
  // fixed-shape academic id, so casing carries no meaning here.
  const users = await Promise.all(
    memberInputs.map((member) =>
      User.findOne({
        urn: { $regex: new RegExp(`^${escapeRegExp(member.urn)}$`, "i") },
        role: ROLES.STUDENT,
      })
    )
  );
  const missingIndex = users.findIndex((user) => !user);
  if (missingIndex !== -1) {
    throw new AppError(`No student found with URN '${memberInputs[missingIndex].urn}'.`, 404);
  }

  const campusIds = users.map((user) => (user.campus ? String(user.campus) : null));
  if (campusIds.some((campusId) => !campusId) || new Set(campusIds).size > 1) {
    throw new AppError(`All of '${groupName}''s members must share the same campus.`, 400);
  }
  const campusId = campusIds[0];

  const config = await settingsService.resolveMajorProjectConfigForCampus(campusId);
  if (config.mode !== MAJOR_PROJECT_MODES.GROUP) {
    throw new AppError(`'${groupName}''s campus is not configured for Group mode.`, 400);
  }
  const { min, max } = resolveTeamSizeRange(config);
  if (memberInputs.length < min || memberInputs.length > max) {
    const requirement = min === max ? `teams of ${min}` : `teams of between ${min} and ${max}`;
    throw new AppError(
      `'${groupName}''s campus requires ${requirement}, but this row has ${memberInputs.length}.`,
      400
    );
  }

  const memberIds = users.map((user) => String(user._id));

  const conflicting = await Team.findOne({
    "members.student": { $in: memberIds },
    status: TEAM_STATUSES.ACTIVE,
    groupName: { $ne: groupName },
  });

  let existing = await Team.findOne({ groupName, status: TEAM_STATUSES.ACTIVE });

  if (conflicting) {
    const conflictingIds = conflicting.members.map((member) => String(member.student)).sort();
    const newIds = [...memberIds].sort();
    const sameMembers =
      conflictingIds.length === newIds.length && conflictingIds.every((id, idx) => id === newIds[idx]);

    // A FULL membership match under a different groupName means staff just
    // relabeled this group in the sheet - relabel the Team instead of
    // erroring. Only safe when no OTHER active team already holds the new
    // name (existing === null, checked above before this mutation).
    if (sameMembers && !existing) {
      conflicting.groupName = groupName;
      existing = conflicting;
    } else {
      throw new AppError(`One of '${groupName}''s members already belongs to a different active team.`, 409);
    }
  }

  if (existing) {
    const existingIds = existing.members.map((member) => String(member.student)).sort();
    const newIds = [...memberIds].sort();
    const sameMembers =
      existingIds.length === newIds.length && existingIds.every((id, idx) => id === newIds[idx]);
    if (!sameMembers) {
      throw new AppError(
        `Group '${groupName}' already has a different membership - dissolve it via Admin before re-syncing.`,
        409
      );
    }

    // Matched by student id, not array position - `existing.members`'
    // stored order (from whenever the team was first created) has no
    // guaranteed relationship to this row's current Member 1/2/3 column
    // order, so index-aligning the two would risk writing a GitHub
    // username onto the wrong member.
    memberInputs.forEach((input, idx) => {
      if (!input.githubUsername) {
        return;
      }
      const userId = String(users[idx]._id);
      const memberEntry = existing.members.find((member) => String(member.student) === userId);
      if (memberEntry) {
        memberEntry.githubUsername = input.githubUsername;
      }
    });
    await existing.save();
    await commitSyncService.creditTeamCommits(existing);
    return "updated";
  }

  const projects = await Promise.all(
    users.map((user) => Project.findOne({ student: user._id, type: PROJECT_TYPES.MAJOR_PROJECT }))
  );
  if (projects.some((project) => !project)) {
    throw new AppError(`Unable to locate a Major Project slot for one of '${groupName}''s members.`, 500);
  }

  const withRepo = projects.filter((project) => project.repository?.submittedAt);
  if (withRepo.length > 1) {
    throw new AppError(
      `More than one of '${groupName}''s members already has a separate repository submission - contact an admin to resolve this before forming the team.`,
      409
    );
  }
  const primaryProject = withRepo[0] || projects[0];

  let team;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const created = await Team.create(
        [
          {
            groupName,
            campus: campusId,
            status: TEAM_STATUSES.ACTIVE,
            members: users.map((user, idx) => ({ student: user._id, githubUsername: memberInputs[idx].githubUsername })),
            primaryProject: primaryProject._id,
          },
        ],
        { session }
      );
      team = created[0];

      for (const project of projects) {
        project.team = team._id;
        await project.save({ session });
      }
    });
  } finally {
    await session.endSession();
  }

  // The primary project may already hold commits captured before the team
  // existed, all credited to its owner.
  await commitSyncService.creditTeamCommits(team);
  return "created";
}

// Manual, admin-triggered only (no automatic polling) - modeled on
// syncScheduler.runSyncSweep's per-item-isolated-error pattern. An
// AppError thrown for one row is recorded and skipped; anything else
// (an unexpected bug or DB failure) propagates and aborts the whole run
// rather than being silently downgraded to "one bad row".
async function syncTeamsFromSheet() {
  const spreadsheetId = requireSpreadsheetId();
  const rows = await readRange(spreadsheetId, `'${SHEET_NAME}'!A2:${columnLetter(COLUMN.PROJECT_REPO)}`);

  let teamsCreated = 0;
  let teamsUpdated = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const rowNumber = i + 2;
    const groupName = (row[COLUMN.GROUP_NAME] || "").trim();
    if (!groupName) {
      continue;
    }

    try {
      const outcome = await syncOneRow({ row, rowNumber, groupName });
      if (outcome === "created") {
        teamsCreated += 1;
      } else {
        teamsUpdated += 1;
      }
    } catch (error) {
      if (error instanceof AppError) {
        errors.push({ row: rowNumber, groupName, message: error.message });
      } else {
        throw error;
      }
    }
  }

  const summary = { ranAt: new Date(), rowsProcessed: rows.length, teamsCreated, teamsUpdated, errors };
  await settingsService.recordTeamSyncSummary(summary);
  return summary;
}

// Best-effort, single-row companion to syncTeamsFromSheet: called right
// after a student's URN is saved (registration or the "Add URN" profile
// flow) so their team forms/updates immediately instead of waiting for an
// admin to next click Sync Teams. Never throws and never touches the
// admin-facing sync summary - a failure here (row not in the sheet yet,
// other members still unregistered, etc.) is entirely expected and must
// not block the URN save that triggered it.
async function trySyncTeamForUrn(urn) {
  const spreadsheetId = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!spreadsheetId || !urn) {
    return;
  }

  try {
    const rows = await readRange(spreadsheetId, `'${SHEET_NAME}'!A2:${columnLetter(COLUMN.PROJECT_REPO)}`);

    const normalizedUrn = urn.trim().toLowerCase();
    const rowIndex = rows.findIndex((row) =>
      COLUMN.MEMBER_URN.some((column) => (row[column] || "").trim().toLowerCase() === normalizedUrn)
    );
    if (rowIndex === -1) {
      return;
    }

    const row = rows[rowIndex];
    const rowNumber = rowIndex + 2;
    const groupName = (row[COLUMN.GROUP_NAME] || "").trim();
    if (!groupName) {
      return;
    }

    await syncOneRow({ row, rowNumber, groupName });
  } catch (error) {
    console.error(`Failed to auto-sync team for URN '${urn}':`, error.message);
  }
}

function parseMemberSlots(row) {
  return [0, 1, 2]
    .map((i) => ({
      name: (row[COLUMN.MEMBER_NAME[i]] || "").trim(),
      urn: (row[COLUMN.MEMBER_URN[i]] || "").trim(),
    }))
    .filter((slot) => slot.urn);
}

async function resolveMemberRegistration(slots) {
  return Promise.all(
    slots.map(async (slot) => ({
      name: slot.name,
      urn: slot.urn,
      registered: Boolean(
        await User.findOne({ urn: { $regex: new RegExp(`^${escapeRegExp(slot.urn)}$`, "i") }, role: ROLES.STUDENT })
      ),
    }))
  );
}

// Read-only counterpart to trySyncTeamForUrn, for the "waiting on
// teammates" UI: looks up this student's row in the sheet and reports
// which listed members already have a matching account, without
// attempting to create/update anything. Returns null when there's nothing
// to show - the sheet isn't configured, this URN isn't listed in any row,
// or the team already exists (the student should just see their team).
async function getPendingGroupStatus(urn) {
  const spreadsheetId = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!spreadsheetId || !urn) {
    return null;
  }

  const rows = await readRange(spreadsheetId, `'${SHEET_NAME}'!A2:${columnLetter(COLUMN.PROJECT_REPO)}`);

  const normalizedUrn = urn.trim().toLowerCase();
  const row = rows.find((r) =>
    COLUMN.MEMBER_URN.some((column) => (r[column] || "").trim().toLowerCase() === normalizedUrn)
  );
  if (!row) {
    return null;
  }

  const groupName = (row[COLUMN.GROUP_NAME] || "").trim();
  if (!groupName) {
    return null;
  }

  const existingTeam = await Team.findOne({ groupName, status: TEAM_STATUSES.ACTIVE });
  if (existingTeam) {
    return null;
  }

  const members = await resolveMemberRegistration(parseMemberSlots(row));
  return { groupName, members };
}

// Admin/teacher-facing counterpart to getPendingGroupStatus: scans every
// row instead of looking for one URN, so staff can see every sheet-listed
// group that hasn't formed a Team yet in one place, instead of only
// surfacing this via a noisy per-row error during a full sync.
async function getPendingGroups() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!spreadsheetId) {
    return [];
  }

  const rows = await readRange(spreadsheetId, `'${SHEET_NAME}'!A2:${columnLetter(COLUMN.PROJECT_REPO)}`);

  const pending = [];
  for (const row of rows) {
    const groupName = (row[COLUMN.GROUP_NAME] || "").trim();
    if (!groupName) {
      continue;
    }

    const existingTeam = await Team.findOne({ groupName, status: TEAM_STATUSES.ACTIVE }).select("_id");
    if (existingTeam) {
      continue;
    }

    const slots = parseMemberSlots(row);
    if (slots.length === 0) {
      continue;
    }

    const members = await resolveMemberRegistration(slots);
    pending.push({ groupName, members });
  }

  return pending;
}

// Best-effort mirrors below: Mongo is authoritative and already durable
// before any of these run, so a Sheets failure here is logged and
// swallowed rather than failing the caller's real request (submitting a
// repository, saving a GitHub username, saving marks) - same convention
// as marksPortalService's write-back helpers. A team with no `groupName`
// predates the sheet model and has nothing to mirror to.

async function updateGroupRepositoryLink(team, repoUrl) {
  if (!team.groupName) {
    return;
  }
  const spreadsheetId = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!spreadsheetId) {
    return;
  }

  try {
    const rowNumber = await findRowNumberByGroupName(spreadsheetId, team.groupName);
    if (!rowNumber) {
      return;
    }
    await updateRange(spreadsheetId, `'${SHEET_NAME}'!${columnLetter(COLUMN.PROJECT_REPO)}${rowNumber}`, [[repoUrl]]);
  } catch (error) {
    console.error("Failed to update repository link in Group Project MasterSheet:", error.message);
  }
}

// `team.members`' stored array order has no guaranteed relationship to
// which Member 1/2/3 column position this student occupies in the actual
// sheet row (the row can be laid out in any order) - so which GitHub
// Account column to write is resolved by reading that row's 3 URN cells
// and matching this student's own URN, not by array position.
async function updateGroupMemberGithubUsername(team, studentId, username) {
  if (!team.groupName) {
    return;
  }
  const spreadsheetId = process.env.GOOGLE_SHEETS_GROUP_PROJECT_ID;
  if (!spreadsheetId) {
    return;
  }

  try {
    const rowNumber = await findRowNumberByGroupName(spreadsheetId, team.groupName);
    if (!rowNumber) {
      return;
    }

    const student = await User.findById(studentId).select("urn");
    if (!student?.urn) {
      return;
    }

    const rows = await readRange(spreadsheetId, `'${SHEET_NAME}'!A${rowNumber}:J${rowNumber}`);
    const row = rows[0] || [];
    const slotIndex = COLUMN.MEMBER_URN.findIndex(
      (column) => (row[column] || "").trim().toUpperCase() === student.urn.toUpperCase()
    );
    if (slotIndex === -1) {
      return;
    }

    const column = columnLetter(COLUMN.MEMBER_GITHUB[slotIndex]);
    await updateRange(spreadsheetId, `'${SHEET_NAME}'!${column}${rowNumber}`, [[username]]);
  } catch (error) {
    console.error("Failed to update GitHub account in Group Project MasterSheet:", error.message);
  }
}

module.exports = {
  resolveTeamSizeRange,
  // Exported for direct testability of the team-size/member-validation
  // logic without going through the Google Sheets API - not otherwise
  // used outside this file (syncTeamsFromSheet/trySyncTeamForUrn call it
  // internally).
  syncOneRow,
  syncTeamsFromSheet,
  trySyncTeamForUrn,
  getPendingGroupStatus,
  getPendingGroups,
  updateGroupRepositoryLink,
  updateGroupMemberGithubUsername,
};
