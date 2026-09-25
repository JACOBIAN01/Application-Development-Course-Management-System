const CapstoneMark = require("../models/CapstoneMark");
const User = require("../models/User");
const Project = require("../models/Project");
const settingsService = require("./settingsService");
const capstoneSheetService = require("./capstoneSheetService");
const AppError = require("../utils/AppError");
const parseMarkValue = require("../utils/parseMarkValue");
const computeDeFinal = require("../utils/computeDeFinal");
const { MARK_SUBJECTS, DE_STACKS } = require("../constants");

async function getTeamCapstoneMarks(teamId) {
  return CapstoneMark.find({ team: teamId });
}

async function getStudentCapstoneMarks(studentId) {
  return CapstoneMark.find({ student: studentId });
}

// Shared by mirrorToSheet below and the two refresh functions further
// down - the pieces every sheet write needs: the member's name + GitHub
// username (from Team.members), their URN (the sheet's matching key -
// from User), and the team's shared repo URL (from the primary Project).
// Returns null in the rare case a student has no URN yet, since URN is
// otherwise mandatory for every student (enforced at registration) and
// there's nothing to write a row against without it.
async function resolveMirrorContext(team, studentId) {
  const memberEntry = team.members.find((m) => String(m.student?._id || m.student) === String(studentId));
  const student = await User.findById(studentId).select("name urn");
  if (!student?.urn) return null;
  const project = await Project.findById(team.primaryProject).select("repository");
  return {
    member: { name: student.name || "", githubUsername: memberEntry?.githubUsername || null },
    urn: student.urn,
    projectRepoUrl: project?.repository?.url || null,
  };
}

async function mirrorToSheet(subject, team, studentId, rubricOrDeRubrics, mark) {
  const context = await resolveMirrorContext(team, studentId);
  if (!context) {
    console.error(`Skipped sheet mirror for student ${studentId}: no URN set.`);
    return;
  }
  const { member, urn, projectRepoUrl } = context;

  if (subject === MARK_SUBJECTS.DE) {
    await capstoneSheetService.mirrorDeMark({ team, member, urn, projectRepoUrl, deRubrics: rubricOrDeRubrics, mark });
  } else {
    await capstoneSheetService.mirrorFlatSubjectMark({ subject, team, member, urn, projectRepoUrl, rubric: rubricOrDeRubrics, mark });
  }
}

// GitHub username changed for one student - refresh only their row's
// leading columns across all 3 tabs (never a rubric/final/remarks cell).
// Best-effort: capstoneSheetService.refreshStudentAcrossTabs already
// catches its own per-tab errors, so a Sheets failure here never blocks
// the caller (submitting a GitHub username).
async function refreshStudentSheetRows(team, studentId) {
  const context = await resolveMirrorContext(team, studentId);
  if (!context) return;
  await capstoneSheetService.refreshStudentAcrossTabs({ team, ...context });
}

// The team's shared repo changed (submitted or cleared) - every member's
// row is affected, not just one, since Project Repo is the same value on
// all 3 rows.
async function refreshTeamSheetRows(team) {
  for (const entry of team.members) {
    const studentId = entry.student?._id || entry.student;
    await refreshStudentSheetRows(team, studentId);
  }
}

async function updateFlatSubjectMarks(team, studentId, subject, { components, final, remarks }) {
  if (subject === MARK_SUBJECTS.DE) {
    throw new AppError("Use the DE-specific update for the DE subject.", 400);
  }
  const rubrics = await settingsService.getCapstoneRubrics();
  const rubric = subject === MARK_SUBJECTS.ASD ? rubrics.asd : rubrics.isd;
  const rubricByKey = new Map(rubric.map((c) => [c.key, c]));

  const update = {};
  if (components && typeof components === "object") {
    for (const [key, value] of Object.entries(components)) {
      if (!rubricByKey.has(key)) throw new AppError(`Unknown rubric component: ${key}`, 400);
      const { maxMarks, label } = rubricByKey.get(key);
      update[`components.${key}`] = parseMarkValue(value, { maxMarks, label });
    }
  }
  if (final !== undefined) {
    update.final = parseMarkValue(final, { maxMarks: null, label: "Final marks" });
  }
  if (remarks !== undefined) {
    update.remarks = remarks === "" ? null : remarks;
  }

  const mark = await CapstoneMark.findOneAndUpdate(
    { team: team._id, student: studentId, subject },
    { $set: update, $setOnInsert: { team: team._id, student: studentId, subject } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await mirrorToSheet(subject, team, studentId, rubric, mark);
  return mark;
}

async function updateDeMarks(team, studentId, { deStacks, deSubScores, remarks }) {
  if (deStacks) {
    for (const stack of deStacks) {
      if (!Object.values(DE_STACKS).includes(stack)) throw new AppError(`Invalid DE stack: ${stack}`, 400);
    }
  }
  const rubrics = await settingsService.getCapstoneRubrics();

  const update = {};
  if (deStacks) update.deStacks = deStacks;
  if (remarks !== undefined) update.remarks = remarks === "" ? null : remarks;
  if (deSubScores && typeof deSubScores === "object") {
    for (const [stack, values] of Object.entries(deSubScores)) {
      if (!Object.values(DE_STACKS).includes(stack)) throw new AppError(`Invalid DE stack: ${stack}`, 400);
      const rubricByKey = new Map((rubrics.de[stack] || []).map((c) => [c.key, c]));
      for (const [key, value] of Object.entries(values || {})) {
        if (!rubricByKey.has(key)) throw new AppError(`Unknown ${stack} rubric component: ${key}`, 400);
        const { maxMarks, label } = rubricByKey.get(key);
        update[`deSubScores.${stack}.${key}`] = parseMarkValue(value, { maxMarks, label });
      }
    }
  }

  let mark = await CapstoneMark.findOneAndUpdate(
    { team: team._id, student: studentId, subject: MARK_SUBJECTS.DE },
    { $set: update, $setOnInsert: { team: team._id, student: studentId, subject: MARK_SUBJECTS.DE } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const final = computeDeFinal(mark.deStacks, mark.deSubScores);
  if (final !== mark.final) {
    mark = await CapstoneMark.findOneAndUpdate({ _id: mark._id }, { $set: { final } }, { new: true });
  }

  await mirrorToSheet(MARK_SUBJECTS.DE, team, studentId, rubrics.de, mark);
  return mark;
}

module.exports = {
  getTeamCapstoneMarks,
  getStudentCapstoneMarks,
  updateFlatSubjectMarks,
  updateDeMarks,
  computeDeFinal,
  refreshStudentSheetRows,
  refreshTeamSheetRows,
};
