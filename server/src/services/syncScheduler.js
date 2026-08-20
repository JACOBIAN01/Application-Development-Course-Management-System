const Project = require("../models/Project");
const Settings = require("../models/Settings");
const { SYNC_FREQUENCIES } = require("../constants");
const commitSyncService = require("./commitSyncService");

// How often the scheduler wakes up to check whether any project is due.
// Independent of the configured sync frequency itself - this just needs to
// be frequent enough that "twice a week" etc. is honored reasonably closely.
const CHECK_INTERVAL_MS = 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
const FREQUENCY_INTERVAL_MS = {
  [SYNC_FREQUENCIES.ONCE_PER_WEEK]: 7 * DAY_MS,
  [SYNC_FREQUENCIES.TWICE_PER_WEEK]: 3.5 * DAY_MS,
  [SYNC_FREQUENCIES.THREE_TIMES_PER_WEEK]: (7 / 3) * DAY_MS,
};

async function getSyncIntervalMs() {
  const settings = await Settings.findOne();
  const frequency = settings?.syncFrequency || SYNC_FREQUENCIES.ONCE_PER_WEEK;
  return FREQUENCY_INTERVAL_MS[frequency];
}

// force=true (the admin "Sync Now" action) syncs every project with a
// submitted repository regardless of when it last synced. The automatic
// hourly scheduler always calls this with force=false, so it keeps
// respecting the admin-configured frequency - "Sync Now" is a manual
// override on top of that, not a change to the schedule itself.
async function runSyncSweep({ force = false } = {}) {
  const filter = { "repository.submittedAt": { $ne: null } };

  if (!force) {
    const intervalMs = await getSyncIntervalMs();
    const dueBefore = new Date(Date.now() - intervalMs);
    filter.$or = [{ lastSyncedAt: null }, { lastSyncedAt: { $lt: dueBefore } }];
  }

  const projects = await Project.find(filter);

  if (projects.length > 0) {
    console.log(`GitHub sync sweep${force ? " (forced)" : ""}: ${projects.length} project(s) to sync`);
  }

  let synced = 0;
  let failed = 0;

  for (const project of projects) {
    try {
      const result = await commitSyncService.syncProjectCommits(project);
      synced += 1;
      console.log(`Synced project ${project._id}: ${result.synced} new commit(s)`);
    } catch (error) {
      // One project's GitHub failure must not stop the rest of the sweep.
      failed += 1;
      console.error(`Sync failed for project ${project._id}:`, error.message);
    }
  }

  const summary = { ranAt: new Date(), projectsChecked: projects.length, synced, failed, forced: force };
  await Settings.findOneAndUpdate({}, { lastSweep: summary }, { upsert: true, setDefaultsOnInsert: true });

  return summary;
}

function startSyncScheduler() {
  runSyncSweep().catch((error) => console.error("Initial sync sweep failed:", error.message));
  setInterval(() => {
    runSyncSweep().catch((error) => console.error("Sync sweep failed:", error.message));
  }, CHECK_INTERVAL_MS);
}

module.exports = { startSyncScheduler, runSyncSweep };
