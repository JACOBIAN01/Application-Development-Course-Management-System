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

// Guards against two sweeps (automatic cron + manual "Sync Now", or two
// overlapping manual triggers) running at once - each project sync is
// several sequential GitHub API calls, so running the full project list
// twice concurrently would roughly double outbound GitHub traffic for no
// benefit (the SHA dedup means the second pass can't find anything the
// first one didn't already capture).
let sweepInProgress = false;

// force=true (the admin "Sync Now" action) syncs every project with a
// submitted repository regardless of when it last synced. The automatic
// hourly scheduler always calls this with force=false, so it keeps
// respecting the admin-configured frequency - "Sync Now" is a manual
// override on top of that, not a change to the schedule itself.
async function runSyncSweep({ force = false } = {}) {
  if (sweepInProgress) {
    throw new Error("A sync sweep is already in progress.");
  }
  sweepInProgress = true;

  try {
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
  } finally {
    sweepInProgress = false;
  }
}

// Starts a sweep without waiting for it to finish, returning immediately.
// Used by the admin's "Sync Now" action: a forced sweep walks every
// project with a submitted repository (hundreds, each several sequential
// GitHub API calls), which can run for minutes - far longer than the
// request will survive crossing the Vercel rewrite proxy in front of this
// API and Render's own gateway, which kill the connection and surface as
// a 502 long before the sweep itself would actually finish (it keeps
// running server-side regardless, since nothing here depends on the
// response). The existing lastSweep status (already polled/displayed on
// the settings page) picks up the result once it completes.
// Returns false without starting anything if a sweep is already running.
function startSyncSweepInBackground(options) {
  if (sweepInProgress) {
    return false;
  }
  runSyncSweep(options).catch((error) => {
    console.error("Background sync sweep failed:", error.message);
  });
  return true;
}

module.exports = { runSyncSweep, startSyncSweepInBackground };
