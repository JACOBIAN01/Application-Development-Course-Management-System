// One-time: two students exchange teams (see teamSwapService). Updates
// MongoDB in a single transaction, then the Group Project sheet, capstone
// tabs and Marks Portal (best-effort; any failure is listed for manual
// follow-up). Run with --dry-run first. To undo, run again with the two
// students' team/URN pairs reversed.
//
//   node scripts/swapTeamMembers.js --team-a "<Group A>" --student-a <URN> \
//        --team-b "<Group B>" --student-b <URN> [--dry-run]
require("dotenv").config();

const connectDB = require("../src/config/db");
const mongoose = require("mongoose");
const { swapMembers } = require("../src/services/teamSwapService");

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? null : process.argv[index + 1];
}

async function run() {
  const options = {
    teamA: arg("team-a"),
    studentA: arg("student-a"),
    teamB: arg("team-b"),
    studentB: arg("student-b"),
    dryRun: process.argv.includes("--dry-run"),
  };
  if (!options.teamA || !options.studentA || !options.teamB || !options.studentB) {
    throw new Error("Usage: --team-a <group> --student-a <URN> --team-b <group> --student-b <URN> [--dry-run]");
  }

  await connectDB();
  const { plan, failures } = await swapMembers(options);

  console.log(options.dryRun ? "Dry run - no changes made:" : "Swap complete:");
  plan.forEach((line) => console.log(`  ${line}`));
  if (failures.length) {
    console.log("Needs manual follow-up (sheet mirrors failed):");
    failures.forEach((line) => console.log(`  ${line}`));
  }
  await mongoose.disconnect();
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
