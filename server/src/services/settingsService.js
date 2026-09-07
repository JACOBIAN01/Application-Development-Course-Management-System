const Settings = require("../models/Settings");
const { SYNC_FREQUENCIES, PROJECT_TYPES } = require("../constants");
const AppError = require("../utils/AppError");
const syncScheduler = require("./syncScheduler");

const DEADLINE_FIELD_BY_TYPE = {
  [PROJECT_TYPES.MAJOR_PROJECT]: "majorProject",
  [PROJECT_TYPES.MINOR_PROJECT_1]: "minorProject1",
  [PROJECT_TYPES.MINOR_PROJECT_2]: "minorProject2",
  [PROJECT_TYPES.MINOR_PROJECT_3]: "minorProject3",
};

async function getSettings() {
  const settings = await Settings.findOne();
  return settings || { syncFrequency: SYNC_FREQUENCIES.ONCE_PER_WEEK, lastSweep: null, deadlines: {} };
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

module.exports = { getSettings, updateSyncFrequency, triggerManualSync, toPublicDeadlines, updateDeadlines };
