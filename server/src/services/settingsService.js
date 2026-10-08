const Settings = require("../models/Settings");
const { SYNC_FREQUENCIES, PROJECT_TYPES, MAJOR_PROJECT_MODES, MARK_SUBJECTS, DE_STACKS } = require("../constants");
const AppError = require("../utils/AppError");
const syncScheduler = require("./syncScheduler");
const campusService = require("./campusService");
// Safe to require at the top: capstoneSheetService never requires
// settingsService (or capstoneMarkService) back, unlike teamRosterService
// below, which does require settingsService and so has to be required
// lazily to avoid a cycle.
const capstoneSheetService = require("./capstoneSheetService");
const CapstoneMark = require("../models/CapstoneMark");
const { SHEET_DEFINITIONS, buildSheetUrl, getSpreadsheetId } = require("../config/sheetsConfig");

const DEADLINE_FIELD_BY_TYPE = {
  [PROJECT_TYPES.MAJOR_PROJECT]: "majorProject",
  [PROJECT_TYPES.MINOR_PROJECT_1]: "minorProject1",
  [PROJECT_TYPES.MINOR_PROJECT_2]: "minorProject2",
  [PROJECT_TYPES.MINOR_PROJECT_3]: "minorProject3",
};

async function getSettings() {
  const settings = await Settings.findOne();
  return (
    settings || {
      syncFrequency: SYNC_FREQUENCIES.ONCE_PER_WEEK,
      lastSweep: null,
      // Must be a real Map (not {}) so callers can uniformly call .get()
      // whether or not a Settings document has ever been saved.
      campusDeadlines: new Map(),
      defaultMajorProjectMode: MAJOR_PROJECT_MODES.INDIVIDUAL,
      defaultMajorTeamSize: 3,
      defaultMajorTeamMinSize: null,
      defaultMajorTeamMaxSize: null,
      majorProjectTeamConfig: new Map(),
      asdRubric: [],
      isdRubric: [],
      deRubric: { rdbms: [], orm: [], mongodb: [] },
      lastTeamSync: null,
    }
  );
}

// The Group Project MasterSheet has exactly 3 member column groups
// (Member 1/2/3) - teamSize can select how many of those are actually
// required for a team, but can never exceed the sheet's physical layout.
const MAX_MAJOR_TEAM_SIZE = 3;

// Maps the internal field-name shape (majorProject, minorProject1, ...) to
// the wire shape keyed by the actual PROJECT_TYPES strings, so the
// frontend doesn't need to know this schema's internal naming.
function toPublicDeadlines(deadlines) {
  const result = {};
  for (const [type, field] of Object.entries(DEADLINE_FIELD_BY_TYPE)) {
    result[type] = deadlines?.[field] || null;
  }
  return result;
}

// There is no platform-wide default anymore - a campus-less student, or a
// campus with no override (or a project type left null within its
// override), simply has no deadline for that type. See DeadlineBadge on
// the frontend, which already renders nothing when a deadline is null -
// this was always a valid state (e.g. a project type with no default
// configured), just now the common one until an admin sets per-campus
// values.
async function resolveDeadlinesForCampus(campusId) {
  if (!campusId) {
    return toPublicDeadlines({});
  }

  const settings = await getSettings();
  const override = settings.campusDeadlines.get(String(campusId));
  return toPublicDeadlines(override || {});
}

// Admin table data: each campus's own override fields (null-filled if none
// set yet) - not the merged/resolved view, since this feeds an editable
// table rather than a single project's badge.
async function getCampusDeadlinesTable() {
  const [settings, campuses] = await Promise.all([getSettings(), campusService.listCampuses()]);

  return campuses.map((campus) => ({
    campusId: campus._id,
    campusName: campus.name,
    isActive: campus.isActive,
    deadlines: toPublicDeadlines(settings.campusDeadlines.get(String(campus._id)) || {}),
  }));
}

// Same partial-update pattern as updateDeadlines, but keyed into the Map
// for one campus. Caller (controller) is responsible for confirming the
// campus actually exists before calling this.
async function updateCampusDeadlines(campusId, deadlinesByType) {
  const update = {};
  for (const [type, field] of Object.entries(DEADLINE_FIELD_BY_TYPE)) {
    if (!(type in deadlinesByType)) {
      continue;
    }
    const value = deadlinesByType[type];
    if (value === null) {
      update[`campusDeadlines.${campusId}.${field}`] = null;
      continue;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError(`Invalid deadline date for ${type}.`, 400);
    }
    update[`campusDeadlines.${campusId}.${field}`] = parsed;
  }

  const settings = await Settings.findOneAndUpdate({}, update, {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
  });

  return toPublicDeadlines(settings.campusDeadlines.get(String(campusId)) || {});
}

// Resolves a campus's Major Project mode + team size settings - override
// fields if set, else the matching global default, so existing campuses
// are unaffected until an admin explicitly changes one.
async function resolveMajorProjectConfigForCampus(campusId) {
  const settings = await getSettings();
  const resolved = {
    mode: settings.defaultMajorProjectMode,
    teamSize: settings.defaultMajorTeamSize,
    minTeamSize: settings.defaultMajorTeamMinSize,
    maxTeamSize: settings.defaultMajorTeamMaxSize,
  };

  if (!campusId) {
    return resolved;
  }

  const override = settings.majorProjectTeamConfig.get(String(campusId));
  if (!override) {
    return resolved;
  }

  if (override.mode !== null && override.mode !== undefined) {
    resolved.mode = override.mode;
  }
  if (override.teamSize !== null && override.teamSize !== undefined) {
    resolved.teamSize = override.teamSize;
  }
  if (override.minTeamSize !== null && override.minTeamSize !== undefined) {
    resolved.minTeamSize = override.minTeamSize;
  }
  if (override.maxTeamSize !== null && override.maxTeamSize !== undefined) {
    resolved.maxTeamSize = override.maxTeamSize;
  }
  return resolved;
}

// Admin table data: each campus's own override (null if none set yet),
// not the merged/resolved view - feeds an editable table.
async function getMajorProjectConfigTable() {
  const [settings, campuses] = await Promise.all([getSettings(), campusService.listCampuses()]);

  return campuses.map((campus) => {
    const override = settings.majorProjectTeamConfig.get(String(campus._id)) || {};
    return {
      campusId: campus._id,
      campusName: campus.name,
      isActive: campus.isActive,
      mode: override.mode ?? null,
      teamSize: override.teamSize ?? null,
      minTeamSize: override.minTeamSize ?? null,
      maxTeamSize: override.maxTeamSize ?? null,
    };
  });
}

// Simple sanity checks only: teamSize can't exceed the sheet's physical
// 3 member-column-group layout, and when more than one of
// teamSize/min/max is set together they must be in non-decreasing order.
// Nothing here enforces these against actual team formation beyond that -
// teamRosterService reads `teamSize` directly to decide how many of the
// sheet's 3 member slots a row must fill.
async function updateMajorProjectConfig(campusId, config) {
  const { mode, teamSize, minTeamSize, maxTeamSize } = config;

  if (mode !== null && mode !== undefined && !Object.values(MAJOR_PROJECT_MODES).includes(mode)) {
    throw new AppError("Invalid Major Project mode.", 400);
  }
  for (const [label, value] of [
    ["teamSize", teamSize],
    ["minTeamSize", minTeamSize],
    ["maxTeamSize", maxTeamSize],
  ]) {
    if (value !== null && value !== undefined && (!Number.isInteger(value) || value < 1 || value > MAX_MAJOR_TEAM_SIZE)) {
      throw new AppError(`${label} must be a whole number between 1 and ${MAX_MAJOR_TEAM_SIZE}.`, 400);
    }
  }
  if (minTeamSize != null && maxTeamSize != null && minTeamSize > maxTeamSize) {
    throw new AppError("minTeamSize cannot be greater than maxTeamSize.", 400);
  }
  if (teamSize != null) {
    if (minTeamSize != null && teamSize < minTeamSize) {
      throw new AppError("teamSize cannot be smaller than minTeamSize.", 400);
    }
    if (maxTeamSize != null && teamSize > maxTeamSize) {
      throw new AppError("teamSize cannot be larger than maxTeamSize.", 400);
    }
  }

  const update = {};
  if ("mode" in config) update[`majorProjectTeamConfig.${campusId}.mode`] = mode;
  if ("teamSize" in config) update[`majorProjectTeamConfig.${campusId}.teamSize`] = teamSize;
  if ("minTeamSize" in config) update[`majorProjectTeamConfig.${campusId}.minTeamSize`] = minTeamSize;
  if ("maxTeamSize" in config) update[`majorProjectTeamConfig.${campusId}.maxTeamSize`] = maxTeamSize;

  const settings = await Settings.findOneAndUpdate({}, update, {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
  });

  const override = settings.majorProjectTeamConfig.get(String(campusId)) || {};
  return {
    mode: override.mode ?? null,
    teamSize: override.teamSize ?? null,
    minTeamSize: override.minTeamSize ?? null,
    maxTeamSize: override.maxTeamSize ?? null,
  };
}

// --- Capstone (ASD/ISD/DE) rubric CRUD ---
//
// Lives here rather than teamRosterService: these are Sheets-aware (each
// subject has its own tab - see capstoneSheetService), but they have no
// relationship to the "Dash" tab/team-roster sync flow that justifies
// teamRosterService's existence, so coupling them there instead would mix
// two unrelated sheet flows into one file for no reason.

function sortRubric(list) {
  return [...(list || [])].sort((a, b) => a.order - b.order);
}

// label -> lowercase-hyphenated + a timestamp suffix so re-adding a
// removed criterion with the same label never collides with old
// CapstoneMark records still keyed by the old key.
function slugify(label) {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `${base || "component"}-${Date.now().toString(36)}`;
}

function capstoneRubricField(subject, deStack) {
  if (subject === MARK_SUBJECTS.ASD) return "asdRubric";
  if (subject === MARK_SUBJECTS.ISD) return "isdRubric";
  if (subject === MARK_SUBJECTS.DE) {
    if (!Object.values(DE_STACKS).includes(deStack)) throw new AppError("A valid DE stack is required.", 400);
    return `deRubric.${deStack}`;
  }
  throw new AppError("Invalid subject.", 400);
}

async function getCapstoneRubrics() {
  const settings = await getSettings();
  return {
    asd: sortRubric(settings.asdRubric),
    isd: sortRubric(settings.isdRubric),
    de: {
      rdbms: sortRubric(settings.deRubric?.rdbms),
      orm: sortRubric(settings.deRubric?.orm),
      mongodb: sortRubric(settings.deRubric?.mongodb),
    },
  };
}

// Column index of a new criterion for a subject/stack: for ASD/ISD it
// lands right before that tab's Final column (start + current length);
// for DE it also has to skip over the other 2 sub-rubric blocks' own
// criteria + subtotal columns that precede or follow it in the fixed
// RDBMS/ORM/MongoDB tab order.
function capstoneColumnIndex(subject, deStack, rubrics, currentLength) {
  if (subject !== MARK_SUBJECTS.DE) {
    return capstoneSheetService.FLAT_RUBRIC_START + currentLength;
  }
  let index = capstoneSheetService.DE_RUBRIC_START;
  for (const stack of Object.values(DE_STACKS)) {
    if (stack === deStack) {
      return index + currentLength;
    }
    index += (rubrics.de[stack] || []).length + 1; // +1 for that stack's subtotal column
  }
  return index;
}

async function addCapstoneRubricComponent({ subject, deStack, label, maxMarks }) {
  if (!label || typeof label !== "string") throw new AppError("A rubric component label is required.", 400);
  const field = capstoneRubricField(subject, deStack);
  const rubrics = await getCapstoneRubrics();
  const currentList = subject === MARK_SUBJECTS.DE ? rubrics.de[deStack] : rubrics[subject];
  const component = { key: slugify(label), label, maxMarks: maxMarks ?? null, order: currentList.length };

  // Structure changes propagate failures (not best-effort) and happen
  // before the Mongo write - a Sheets failure aborts before Settings
  // changes, so the column layout can never silently drift out of sync.
  const insertAtIndex = capstoneColumnIndex(subject, deStack, rubrics, currentList.length);
  await capstoneSheetService.insertRubricColumn(subject, insertAtIndex, label);

  await Settings.findOneAndUpdate({}, { $push: { [field]: component } }, { upsert: true, setDefaultsOnInsert: true });
  return component;
}

async function removeCapstoneRubricComponent({ subject, deStack, key }) {
  const field = capstoneRubricField(subject, deStack);
  const rubrics = await getCapstoneRubrics();
  const currentList = subject === MARK_SUBJECTS.DE ? rubrics.de[deStack] : rubrics[subject];
  const index = currentList.findIndex((component) => component.key === key);
  if (index === -1) throw new AppError("Rubric component not found.", 404);

  const columnIndex = capstoneColumnIndex(subject, deStack, rubrics, index);
  await capstoneSheetService.deleteRubricColumn(subject, columnIndex);

  await Settings.findOneAndUpdate({}, { $pull: { [field]: { key } } });

  if (subject === MARK_SUBJECTS.DE) {
    await CapstoneMark.updateMany({}, { $unset: { [`deSubScores.${deStack}.${key}`]: "" } });
  } else {
    await CapstoneMark.updateMany({}, { $unset: { [`components.${key}`]: "" } });
  }
}

// Flat list of every currently-configured Google Sheet (name + link) for
// the admin "Google Sheets" tab - reuses campusService.listCampuses() the
// same way getCampusDeadlinesTable/getMajorProjectConfigTable already do.
// A sheet with no env var set yet is simply omitted, not flagged.
async function getGoogleSheetsDirectory() {
  const campuses = await campusService.listCampuses();
  const rows = [];

  for (const def of SHEET_DEFINITIONS) {
    if (def.scope === "global") {
      const id = process.env[def.envVar];
      if (id) rows.push({ name: def.label, url: buildSheetUrl(id) });
    } else {
      for (const campus of campuses) {
        const id = getSpreadsheetId(def.envPrefix, campus.name);
        if (id) rows.push({ name: `${def.label} — ${campus.name}`, url: buildSheetUrl(id) });
      }
    }
  }
  return rows;
}

async function recordTeamSyncSummary(summary) {
  await Settings.findOneAndUpdate(
    {},
    { lastTeamSync: summary },
    { upsert: true, setDefaultsOnInsert: true }
  );
}

// Kicks off a full forced sweep in the background and returns immediately
// (see syncScheduler.startSyncSweepInBackground for why it can't await the
// sweep itself). `started` is false if a sweep was already running.
async function triggerManualSync() {
  const started = syncScheduler.startSyncSweepInBackground({ force: true });
  const settings = await getSettings();
  return { started, settings };
}

// Lazily required - teamRosterService imports settingsService (for major
// project config access), so requiring it back at the top of this file
// would create a require cycle. Required inline instead, at call time
// only.
async function triggerTeamSync() {
  const teamRosterService = require("./teamRosterService");
  return teamRosterService.syncTeamsFromSheet();
}

async function updateSyncFrequency(syncFrequency) {
  if (!Object.values(SYNC_FREQUENCIES).includes(syncFrequency)) {
    throw new AppError("Invalid sync frequency.", 400);
  }

  const settings = await Settings.findOneAndUpdate(
    {},
    { syncFrequency },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return settings;
}

module.exports = {
  getSettings,
  updateSyncFrequency,
  triggerManualSync,
  triggerTeamSync,
  toPublicDeadlines,
  resolveDeadlinesForCampus,
  getCampusDeadlinesTable,
  updateCampusDeadlines,
  resolveMajorProjectConfigForCampus,
  getMajorProjectConfigTable,
  updateMajorProjectConfig,
  getGoogleSheetsDirectory,
  recordTeamSyncSummary,
  getCapstoneRubrics,
  addCapstoneRubricComponent,
  removeCapstoneRubricComponent,
};
