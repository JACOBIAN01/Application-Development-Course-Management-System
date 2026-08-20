const syncScheduler = require("../services/syncScheduler");

// Called by an external scheduler (e.g. a Render Cron Job) on a fixed
// interval, replacing the in-process setInterval loop that isn't reliable
// on hosting where the server can spin down when idle. Runs the same
// due-time check the old scheduler used (force: false) - only syncs
// projects that are actually due under the admin-configured frequency.
async function syncSweep(req, res, next) {
  try {
    const summary = await syncScheduler.runSyncSweep();
    res.json({ summary });
  } catch (error) {
    next(error);
  }
}

module.exports = { syncSweep };
