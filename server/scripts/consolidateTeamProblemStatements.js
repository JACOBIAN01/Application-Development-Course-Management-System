// One-time (safe to re-run) migration: a team now holds ONE problem
// statement, stored on Team.primaryProject (see
// teamService.selectTeamProblemStatement). Before that, every teammate
// could hold a different one on their own Project.
//
// For each active team:
//   1. Keep the primary Project's statement. If it has none, promote the
//      first teammate's (donor is cleared first so the (sheetId, campus)
//      unique index never sees a duplicate).
//   2. Record `selectedBy` on the kept statement (its owner).
//   3. Clear every other member's statement and release the freed,
//      non-shared rows back to "Not Chosen" in the sheet (best-effort).
//   4. Temporary grant: clear `changedAt` on the kept statement so the
//      team's picker gets one more change. Team members only.
//
//   node scripts/consolidateTeamProblemStatements.js --dry-run
//   node scripts/consolidateTeamProblemStatements.js
require("dotenv").config();

const connectDB = require("../src/config/db");
const mongoose = require("mongoose");
const Team = require("../src/models/Team");
const Project = require("../src/models/Project");
const problemStatementService = require("../src/services/problemStatementService");
const campusService = require("../src/services/campusService");
const { PROJECT_TYPES, TEAM_STATUSES } = require("../src/constants");

const EMPTY_STATEMENT = {
  sheetId: null,
  title: null,
  description: null,
  campus: null,
  shared: false,
  selectedAt: null,
  selectedBy: null,
  changedAt: null,
};

const hasStatement = (project) => Boolean(project?.problemStatement?.sheetId);

async function run() {
  await connectDB();
  const dryRun = process.argv.includes("--dry-run");

  const teams = await Team.find({ status: TEAM_STATUSES.ACTIVE });
  console.log(`Found ${teams.length} active team(s).${dryRun ? " (dry run)" : ""}`);

  let changedTeams = 0;
  let released = 0;
  let grantedChange = 0;

  for (const team of teams) {
    const primary = await Project.findById(team.primaryProject);
    if (!primary) {
      console.log(`Team ${team._id}: primary project missing - skipped.`);
      continue;
    }

    const others = await Project.find({
      _id: { $ne: primary._id },
      team: team._id,
      type: PROJECT_TYPES.MAJOR_PROJECT,
    });

    let keptFrom = primary;
    if (!hasStatement(primary)) {
      keptFrom = others.find(hasStatement) || primary;
    }
    if (!hasStatement(keptFrom)) {
      continue; // nobody on this team has picked anything
    }

    const kept = keptFrom.problemStatement.toObject();
    const toClear = others.filter(hasStatement);
    const freed = toClear
      .map((project) => project.problemStatement)
      .filter((ps) => ps.sheetId !== kept.sheetId && !ps.shared)
      .map((ps) => ({ sheetId: ps.sheetId, campusId: ps.campus }));
    const promoted = String(keptFrom._id) !== String(primary._id);
    const needsChangeGrant = Boolean(kept.changedAt);

    console.log(
      `Team ${team._id}: keep "${kept.title}" (${promoted ? "promoted from teammate" : "primary"}); ` +
        `clear ${toClear.length} other pick(s); release ${freed.length}; reset change: ${needsChangeGrant}`
    );
    changedTeams += 1;
    released += freed.length;
    grantedChange += needsChangeGrant ? 1 : 0;
    if (dryRun) {
      continue;
    }

    // Clear donors first so the unique index never sees two holders.
    for (const project of toClear) {
      project.problemStatement = { ...EMPTY_STATEMENT };
      await project.save();
    }
    primary.problemStatement = {
      ...kept,
      selectedBy: kept.selectedBy || keptFrom.student,
      changedAt: null,
    };
    await primary.save();

    for (const { sheetId, campusId } of freed) {
      await problemStatementService.releaseChosen(sheetId, await campusService.getCampusNameById(campusId));
    }
  }

  console.log(
    `${dryRun ? "Would update" : "Updated"} ${changedTeams} team(s); ` +
      `${dryRun ? "would release" : "released"} ${released} statement(s); ` +
      `${grantedChange} extra change(s) granted.`
  );
  await mongoose.disconnect();
}

run().catch((error) => {
  console.error("Consolidation failed:", error.message);
  process.exit(1);
});
