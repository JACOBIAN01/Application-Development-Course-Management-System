// One-time (safe to re-run) migration: normalizes every student's stored
// urn to uppercase, now that User.js's urn field applies `uppercase: true`
// to every future assignment/save. Documents written before that change
// may still hold mixed-case urns.
//
// Detects real pre-existing case-insensitive duplicates first (two
// distinct accounts whose urns differ only by case) and leaves those
// untouched - they need a human to decide which is correct, never guessed
// or auto-resolved. Every other urn is uppercased via a direct updateOne
// (schema validation isn't needed - an uppercased string is still valid).
//
//   node scripts/normalizeUrnCasing.js --dry-run
//   node scripts/normalizeUrnCasing.js
require("dotenv").config();

const connectDB = require("../../src/config/db");
const mongoose = require("mongoose");
const User = require("../../src/models/User");
const { ROLES } = require("../../src/constants");

async function run() {
  await connectDB();
  const dryRun = process.argv.includes("--dry-run");

  const students = await User.find({ role: ROLES.STUDENT, urn: { $type: "string", $ne: "" } }).select("_id urn");
  console.log(`Found ${students.length} student(s) with a urn set.`);

  const byUpper = new Map();
  for (const student of students) {
    const upper = student.urn.toUpperCase();
    if (!byUpper.has(upper)) {
      byUpper.set(upper, []);
    }
    byUpper.get(upper).push(student);
  }

  const duplicates = [...byUpper.entries()].filter(([, group]) => group.length > 1);
  if (duplicates.length > 0) {
    console.log(`Found ${duplicates.length} case-insensitive URN collision(s) - left untouched, resolve manually:`);
    duplicates.forEach(([upper, group]) => {
      console.log(`  ${upper}: ${group.map((u) => `${u._id} (${u.urn})`).join(", ")}`);
    });
  }

  const toUpdate = students.filter(
    (student) => byUpper.get(student.urn.toUpperCase()).length === 1 && student.urn !== student.urn.toUpperCase()
  );
  console.log(`${toUpdate.length} urn(s) need uppercasing.`);

  if (dryRun) {
    console.log("Dry run - no changes written.");
    await mongoose.disconnect();
    return;
  }

  let updated = 0;
  for (const student of toUpdate) {
    await User.updateOne({ _id: student._id }, { $set: { urn: student.urn.toUpperCase() } });
    updated += 1;
  }

  console.log(`Done. ${updated} urn(s) uppercased. ${duplicates.length} collision(s) still need manual resolution.`);
  await mongoose.disconnect();
}

run().catch((error) => {
  console.error("Normalize URN casing failed:", error);
  process.exit(1);
});
