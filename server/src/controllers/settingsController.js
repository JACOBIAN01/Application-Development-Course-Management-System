const settingsService = require("../services/settingsService");
const { SYNC_FREQUENCIES } = require("../constants");

function toPublicSettings(settings) {
  return {
    syncFrequency: settings.syncFrequency,
    lastSweep: settings.lastSweep || null,
    deadlines: settingsService.toPublicDeadlines(settings.deadlines),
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
    const { syncFrequency, deadlines } = req.body;
    let settings = null;

    if (syncFrequency !== undefined) {
      settings = await settingsService.updateSyncFrequency(syncFrequency);
    }
    if (deadlines && typeof deadlines === "object") {
      settings = await settingsService.updateDeadlines(deadlines);
    }
    if (!settings) {
      settings = await settingsService.getSettings();
    }

    res.json({ settings: toPublicSettings(settings) });
  } catch (error) {
    next(error);
  }
}

// Open to all authenticated roles (unlike the broader GET / above, which
// is admin+teacher only and also returns lastSweep/syncFrequency) -
// students need to see their own deadlines but nothing else here.
async function getDeadlines(req, res, next) {
  try {
    const settings = await settingsService.getSettings();
    res.json({ deadlines: settingsService.toPublicDeadlines(settings.deadlines) });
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

module.exports = { getSettings, updateSettings, syncNow, getDeadlines };
