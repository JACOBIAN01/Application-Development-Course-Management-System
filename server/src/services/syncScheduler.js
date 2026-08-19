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

async function runSyncSweep() {
  const intervalMs = await getSyncIntervalMs();
  const dueBefore = new Date(Date.now() - intervalMs);

  const dueProjects = await Project.find({
    "repository.submittedAt": { $ne: null },
    $or: [{ lastSyncedAt: null }, { lastSyncedAt: { $lt: dueBefore } }],
  });

  if (dueProjects.length === 0) {
    return;
  }

  console.log(`GitHub sync sweep: ${dueProjects.length} project(s) due`);

  for (const project of dueProjects) {
    try {
      const result = await commitSyncService.syncProjectCommits(project);
      console.log(`Synced project ${project._id}: ${result.synced} new commit(s)`);
    } catch (error) {
      // One project's GitHub failure must not stop the rest of the sweep.
      console.error(`Sync failed for project ${project._id}:`, error.message);
    }
  }
}

function startSyncScheduler() {
  runSyncSweep().catch((error) => console.error("Initial sync sweep failed:", error.message));
  setInterval(() => {
    runSyncSweep().catch((error) => console.error("Sync sweep failed:", error.message));
  }, CHECK_INTERVAL_MS);
}

module.exports = { startSyncScheduler, runSyncSweep };
