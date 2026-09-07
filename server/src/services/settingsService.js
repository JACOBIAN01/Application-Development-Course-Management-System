const Settings = require("../models/Settings");
const { SYNC_FREQUENCIES, PROJECT_TYPES } = require("../constants");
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
      deadlines: {},
      // Must be a real Map (not {}) so callers can uniformly call .get()
      // whether or not a Settings document has ever been saved.
      campusDeadlines: new Map(),
    }
  );
}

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

// Informational only - not enforced against late submissions. Partial:
// only project types present in deadlinesByType are touched, so an admin
// updating one type's deadline never clobbers the others.
async function updateDeadlines(deadlinesByType) {
  const update = {};
  for (const [type, field] of Object.entries(DEADLINE_FIELD_BY_TYPE)) {
    if (!(type in deadlinesByType)) {
      continue;
    }
    const value = deadlinesByType[type];
    if (value === null) {
      update[`deadlines.${field}`] = null;
      continue;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError(`Invalid deadline date for ${type}.`, 400);
    }
    update[`deadlines.${field}`] = parsed;
  }

  return Settings.findOneAndUpdate({}, update, { upsert: true, new: true, setDefaultsOnInsert: true });
}

// Merges the campus-specific override (if any) over the global default -
// a campus with no entry, or a field left null within its entry, falls
// back to the matching global `deadlines` value.
async function resolveDeadlinesForCampus(campusId) {
  const settings = await getSettings();
  const resolved = toPublicDeadlines(settings.deadlines);

  if (!campusId) {
    return resolved;
  }

  const override = settings.campusDeadlines.get(String(campusId));
  if (!override) {
    return resolved;
  }

  const overridePublic = toPublicDeadlines(override);
  for (const type of Object.values(PROJECT_TYPES)) {
    if (overridePublic[type] !== null) {
      resolved[type] = overridePublic[type];
    }
  }
  return resolved;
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

async function triggerManualSync() {
  await syncScheduler.runSyncSweep({ force: true });
  return getSettings();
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
  toPublicDeadlines,
  updateDeadlines,
  resolveDeadlinesForCampus,
  getCampusDeadlinesTable,
  updateCampusDeadlines,
};
