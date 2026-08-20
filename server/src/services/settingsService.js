const Settings = require("../models/Settings");
const { SYNC_FREQUENCIES } = require("../constants");
const AppError = require("../utils/AppError");
const syncScheduler = require("./syncScheduler");

async function getSettings() {
  const settings = await Settings.findOne();
  return settings || { syncFrequency: SYNC_FREQUENCIES.ONCE_PER_WEEK, lastSweep: null };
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

module.exports = { getSettings, updateSyncFrequency, triggerManualSync };
