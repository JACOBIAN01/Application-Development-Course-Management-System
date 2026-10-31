// Adds students to the viva eligible list by URN, in bulk (same rules as
// the "Add Students" button: students without a campus are skipped). Also
// pre-creates each student's Viva Marks sheet row. Run with --dry-run
// first: it only reads, and reports which URNs match.
//
//   node scripts/addVivaEligible.js --file urns.txt --added-by <admin email> [--dry-run]
//
// The file has one student per line; the first token that looks like a URN
// (e.g. E25B070679) is used, so a pasted "Name<TAB>URN<TAB>..." list works.
// To undo for one student, use Remove on the Viva page's Eligible Students tab.
require("dotenv").config();

const fs = require("fs");
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const User = require("../src/models/User");
const VivaEligibility = require("../src/models/VivaEligibility");
const { ROLES } = require("../src/constants");
const vivaSlotService = require("../src/services/vivaSlotService");

const URN_PATTERN = /\b[A-Z]\d{2}[A-Z0-9]{4,}\b/i;

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? null : process.argv[index + 1];
}

function readUrns(file) {
  const urns = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.match(URN_PATTERN)?.[0]?.toUpperCase())
    .filter(Boolean);
  return [...new Set(urns)];
}

async function run() {
  const file = arg("file");
  const addedByEmail = arg("added-by");
  const dryRun = process.argv.includes("--dry-run");
  if (!file || !addedByEmail) {
    throw new Error("Usage: --file <urns.txt> --added-by <admin email> [--dry-run]");
  }

  const urns = readUrns(file);
  // A dry run must not create the new viva collections/indexes, so it skips
  // connectDB's index initialisation.
  if (dryRun) {
    await mongoose.connect(process.env.MONGODB_URI);
  } else {
    await connectDB();
  }

  const actor = await User.findOne({ email: addedByEmail.toLowerCase(), role: ROLES.ADMIN });
  if (!actor) {
    throw new Error(`No admin account with email ${addedByEmail}.`);
  }

  const students = await User.find({ urn: { $in: urns }, role: ROLES.STUDENT }).populate("campus", "name");
  const byUrn = new Map(students.map((student) => [student.urn, student]));
  const notFound = urns.filter((urn) => !byUrn.has(urn));
  const noCampus = students.filter((student) => !student.campus);
  const already = new Set(
    (await VivaEligibility.find({ student: { $in: students.map((s) => s._id) } })).map((e) => String(e.student))
  );
  const campusCounts = {};
  for (const student of students) {
    const name = student.campus?.name || "(no campus)";
    campusCounts[name] = (campusCounts[name] || 0) + 1;
  }

  console.log(`URNs in file: ${urns.length}`);
  console.log(`Matched students: ${students.length}  ${JSON.stringify(campusCounts)}`);
  console.log(`Already eligible: ${already.size}`);
  if (notFound.length) console.log(`No student account with URN (${notFound.length}): ${notFound.join(", ")}`);
  if (noCampus.length) console.log(`Skipped, no campus (${noCampus.length}): ${noCampus.map((s) => s.urn).join(", ")}`);

  if (dryRun) {
    console.log(`Dry run - would add ${students.length - noCampus.length - already.size} student(s). No changes made.`);
  } else {
    const result = await vivaSlotService.addEligible(
      actor,
      students.map((student) => student._id),
      { awaitRosterRows: true }
    );
    console.log(`Added: ${result.added}. Already eligible: ${result.alreadyEligible}. Skipped: ${result.skipped.length}.`);
  }
  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
