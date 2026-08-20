const settingsService = require("../services/settingsService");
const { SYNC_FREQUENCIES } = require("../constants");

function toPublicSettings(settings) {
  return {
    syncFrequency: settings.syncFrequency,
    lastSweep: settings.lastSweep || null,
  };
}

async function getSettings(req, res, next) {
  try {
    const settings = await settingsService.getSettings();
    res.json({ settings: toPublicSettings(settings), availableFrequencies: Object.values(SYNC_FREQUENCIES) });
  } catch (error) {
    next(error);
  }
}

async function updateSettings(req, res, next) {
  try {
    const { syncFrequency } = req.body;
    const settings = await settingsService.updateSyncFrequency(syncFrequency);
    res.json({ settings: toPublicSettings(settings) });
  } catch (error) {
    next(error);
  }
}

async function syncNow(req, res, next) {
  try {
    const settings = await settingsService.triggerManualSync();
    res.json({ settings: toPublicSettings(settings) });
  } catch (error) {
    next(error);
  }
}

module.exports = { getSettings, updateSettings, syncNow };
