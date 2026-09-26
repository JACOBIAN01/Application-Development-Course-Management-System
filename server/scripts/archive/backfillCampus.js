// One-time migration: seeds the initial RU/ADYPU campuses and backfills
// campus assignment onto existing students and their already-selected
// problem statements. Safe to re-run (idempotent) - only touches records
// that are missing a campus.
//
// Run manually once, right after deploying multi-campus support and
// before any new student registrations (registration now requires an
// active Campus matching the student's email domain to exist):
//   node scripts/backfillCampus.js
require("dotenv").config();

const connectDB = require("../../src/config/db");
const mongoose = require("mongoose");
const Campus = require("../../src/models/Campus");
const User = require("../../src/models/User");
const Project = require("../../src/models/Project");
const { ROLES } = require("../../src/constants");

const INITIAL_CAMPUSES = [
  { name: "RU", emailDomain: "nst.rishihood.edu.in" },
  { name: "ADYPU", emailDomain: "adypu.edu.in" },
];

function emailDomain(email) {
  return (email || "").split("@")[1]?.toLowerCase() || null;
}

async function seedCampuses() {
  const campuses = [];
  for (const seed of INITIAL_CAMPUSES) {
    let campus = await Campus.findOne({ emailDomain: seed.emailDomain });
    if (!campus) {
      campus = await Campus.create(seed);
      console.log(`Created campus "${campus.name}" (${campus.emailDomain}).`);
    }
    campuses.push(campus);
  }
  return campuses;
}

async function backfillStudentCampuses(campuses) {
  const students = await User.find({ role: ROLES.STUDENT, campus: null });
  let assigned = 0;
  let unmatched = 0;

  for (const student of students) {
    const domain = emailDomain(student.email);
    const match = campuses.find((campus) => campus.emailDomain === domain);
    if (match) {
      student.campus = match._id;
      await student.save();
      assigned++;
    } else {
      unmatched++;
    }
  }

  console.log(`Students backfilled: ${assigned} assigned, ${unmatched} left unmatched (no campus for their domain).`);
}

async function backfillProjectCampuses() {
  const projects = await Project.find({
    "problemStatement.sheetId": { $type: "string" },
    "problemStatement.campus": null,
  }).populate("student", "campus");

  let updated = 0;
  let skipped = 0;

  for (const project of projects) {
    const studentCampus = project.student?.campus;
    if (!studentCampus) {
      skipped++;
      continue;
    }
    project.problemStatement.campus = studentCampus;
    await project.save();
    updated++;
  }

  console.log(`Projects backfilled: ${updated} updated, ${skipped} skipped (owning student has no campus).`);
}

async function run() {
  await connectDB();
  const campuses = await seedCampuses();
  await backfillStudentCampuses(campuses);
  await backfillProjectCampuses();
  await mongoose.disconnect();
  console.log("Done.");
}

run().catch((error) => {
  console.error("Backfill failed:", error);
  process.exit(1);
});
