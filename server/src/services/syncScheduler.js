const Project = require("../models/Project");
const Settings = require("../models/Settings");
const Team = require("../models/Team");
const { SYNC_FREQUENCIES } = require("../constants");
const commitSyncService = require("./commitSyncService");

// No in-process timer here - the app doesn't run continuously on its
// hosting (free-tier Render spins down when idle), so an in-process
// setInterval isn't reliable. runSyncSweep() is instead invoked by an
// external scheduler (a Render Cron Job hitting
// POST /api/internal/sync-sweep) and by the admin's manual "Sync Now"
// (POST /api/settings/sync-now, force: true).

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
      // A teamed project's shared repository is only ever synced here via
      // its `primaryProject` doc (the only one that ever has
      // repository.submittedAt set - see teamService/teamRosterService).
      // Build the GitHub-login-to-student map from the team's members so
      // each commit gets credited to whoever actually authored it.
      let memberLookup;
      if (project.team) {
        const team = await Team.findById(project.team).select("members");
        if (team) {
          memberLookup = new Map(
            team.members.filter((member) => member.githubUsername).map((member) => [member.githubUsername, member.student])
          );
        }
      }

      const result = await commitSyncService.syncProjectCommits(project, { memberLookup });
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

module.exports = { runSyncSweep };
