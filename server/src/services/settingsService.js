const Settings = require("../models/Settings");
const { SYNC_FREQUENCIES, PROJECT_TYPES, MAJOR_PROJECT_MODES } = require("../constants");
const AppError = require("../utils/AppError");
const syncScheduler = require("./syncScheduler");
const campusService = require("./campusService");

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
      majorProjectRubric: [],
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

// Sorted by `order` so a freshly-added component always lands last, right
// before Final Marks, matching the sheet's column layout.
async function getMajorProjectRubric() {
  const settings = await getSettings();
  return [...(settings.majorProjectRubric || [])].sort((a, b) => a.order - b.order);
}

async function addMajorProjectRubricComponent(component) {
  await Settings.findOneAndUpdate(
    {},
    { $push: { majorProjectRubric: component } },
    { upsert: true, setDefaultsOnInsert: true }
  );
}

async function removeMajorProjectRubricComponent(key) {
  await Settings.findOneAndUpdate({}, { $pull: { majorProjectRubric: { key } } });
}

async function recordTeamSyncSummary(summary) {
  await Settings.findOneAndUpdate(
    {},
    { lastTeamSync: summary },
    { upsert: true, setDefaultsOnInsert: true }
  );
}

async function triggerManualSync() {
  await syncScheduler.runSyncSweep({ force: true });
  return getSettings();
}

// Lazily required - teamRosterService imports settingsService (for rubric
// access), so requiring it back at the top of this file would create a
// require cycle. Required inline instead, at call time only.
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
  getMajorProjectRubric,
  addMajorProjectRubricComponent,
  removeMajorProjectRubricComponent,
  recordTeamSyncSummary,
};
