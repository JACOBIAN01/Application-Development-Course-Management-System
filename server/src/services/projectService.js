const mongoose = require("mongoose");
const Project = require("../models/Project");
const Commit = require("../models/Commit");
const { PROJECT_TYPES, PROJECT_STATUSES, PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS } = require("../constants");
const AppError = require("../utils/AppError");
const problemStatementService = require("./problemStatementService");
const githubService = require("./githubService");
const marksPortalService = require("./marksPortalService");
const campusService = require("./campusService");
const fileUploadService = require("./fileUploadService");

const PROJECT_TYPE_ORDER = Object.values(PROJECT_TYPES);

const EXECUTABLE_EXTENSION_BY_TYPE = {
  [PROJECT_TYPES.MINOR_PROJECT_2]: ".dmg", // Desktop Application
  [PROJECT_TYPES.MINOR_PROJECT_3]: ".apk", // Mobile Application
};

// A student always has exactly one project per type. Called after
// registration, and defensively before listing projects, so a student
// never ends up missing a slot.
//
// Concurrent calls for the same student (e.g. two dashboard requests
// racing right after login) can both see the same missing types. Each
// slot is created with an upsert so a losing request's duplicate-key
// collision on the {student, type} unique index is treated as "the slot
// already exists" rather than an error.
async function ensureStudentProjects(studentId) {
  const existing = await Project.find({ student: studentId }).select("type");
  const existingTypes = new Set(existing.map((p) => p.type));
  const missingTypes = Object.values(PROJECT_TYPES).filter((type) => !existingTypes.has(type));

  if (missingTypes.length === 0) {
    return;
  }

  await Promise.all(
    missingTypes.map(async (type) => {
      try {
        await Project.updateOne(
          { student: studentId, type },
          { $setOnInsert: { student: studentId, type } },
          { upsert: true }
        );
      } catch (error) {
        // A concurrent request can still lose a duplicate-key race on the
        // {student, type} unique index even with an upsert - that means the
        // slot now exists, which is exactly what this function guarantees.
        if (error.code !== 11000) {
          throw error;
        }
      }
    })
  );
}

// Status reflects actual project state rather than being set directly by
// any single action. "Completed" is left alone once set — the requirements
// don't define an automatic trigger for it, so it's an administrative state.
function deriveStatus({ hasProblemStatement, hasRepository, commitCount, currentStatus }) {
  if (currentStatus === PROJECT_STATUSES.COMPLETED) {
    return PROJECT_STATUSES.COMPLETED;
  }
  if (hasRepository && commitCount > 0) {
    return PROJECT_STATUSES.IN_PROGRESS;
  }
  if (hasRepository) {
    return PROJECT_STATUSES.REPOSITORY_SUBMITTED;
  }
  if (hasProblemStatement) {
    return PROJECT_STATUSES.PROBLEM_SELECTED;
  }
  return PROJECT_STATUSES.NOT_STARTED;
}

async function recalculateStatus(project) {
  const commitCount = await Commit.countDocuments({ project: project._id });
  const nextStatus = deriveStatus({
    hasProblemStatement: Boolean(project.problemStatement?.selectedAt),
    hasRepository: Boolean(project.repository?.submittedAt),
    commitCount,
    currentStatus: project.status,
  });

  if (nextStatus !== project.status) {
    project.status = nextStatus;
    await project.save();
  }

  return { project, commitCount };
}

// A student may select a problem statement and change it any number of
// times, at most once per PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS (measured
// from the previous selection). Every selection is appended to
// problemStatement.history.
//
// Exclusivity is per-campus, not global: the Google Sheet's own
// STATUS/URN columns are a single global cell and can't represent "chosen
// by campus A but not campus B", so they are not used to gate selection
// here (only as a best-effort informational mirror via markChosen /
// releaseChosen below). Mongo's compound (sheetId, campus) unique index is
// the real, authoritative lock.
async function selectProblemStatement(project, sheetId, student) {
  // Exclusivity above is keyed on (sheetId, campus) - a student with no
  // campus would otherwise be pooled with every other campus-less student
  // under a shared `campus: null` key instead of being scoped correctly.
  // A missing URN also means no Marks Portal/Viva Marks roster row is
  // reliably reachable. Both are backend-enforced, not just hidden in the
  // UI - see docs/product-requirements.md §5b.
  if (!student.campus || !student.urn) {
    throw new AppError(
      "Please resolve the missing campus/URN warning on your profile before selecting a problem statement.",
      400
    );
  }

  const isChange = Boolean(project.problemStatement?.sheetId);

  if (isChange) {
    if (project.problemStatement.sheetId === sheetId) {
      throw new AppError("This is already your selected problem statement.", 400);
    }
    const availableAt = new Date((project.problemStatement.selectedAt?.getTime() ?? 0) + PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS);
    if (availableAt > new Date()) {
      throw new AppError(
        `You can change your problem statement again after ${availableAt.toUTCString()}.`,
        429
      );
    }
  }

  const problemStatement = await problemStatementService.findBySheetId(sheetId);
  const isShared = problemStatement.status === problemStatementService.SHARED;

  if (isShared && project.type === PROJECT_TYPES.MAJOR_PROJECT) {
    throw new AppError("This problem statement is only available for Minor Projects.", 400);
  }

  // Shared problem statements are admin-designated as unlimited - any
  // number of students may hold one at once, so exclusivity is skipped
  // entirely (see the partial unique index on Project for the matching
  // exemption).
  if (!isShared) {
    const alreadyTakenInCampus = await Project.exists({
      "problemStatement.sheetId": sheetId,
      "problemStatement.campus": student.campus,
    });
    if (alreadyTakenInCampus) {
      throw new AppError("This problem statement has already been selected by another student.", 409);
    }
  }

  const previousSheetId = project.problemStatement?.sheetId || null;
  const previousCampusId = project.problemStatement?.campus || null;
  const previousWasShared = Boolean(project.problemStatement?.shared);

  const selectedAt = new Date();
  const previousHistory = project.problemStatement?.history?.toObject() || [];
  project.problemStatement = {
    sheetId: problemStatement.sheetId,
    title: problemStatement.title,
    description: problemStatement.description,
    campus: student.campus,
    shared: isShared,
    selectedAt,
    selectedBy: student._id,
    changedAt: isChange ? selectedAt : null,
    history: [
      ...previousHistory,
      {
        sheetId: problemStatement.sheetId,
        title: problemStatement.title,
        selectedBy: student._id,
        selectedByName: student.name || null,
        selectedAt,
      },
    ],
  };

  try {
    await project.save();
  } catch (error) {
    // The compound partial unique index on (problemStatement.sheetId,
    // problemStatement.campus) is the real concurrency guard: two students
    // from the same campus racing on the same sheet row can both pass the
    // check above, but only one save() here can win. Shared picks are
    // excluded from that index entirely, so this can't fire for them.
    if (error.code === 11000) {
      throw new AppError("This problem statement has already been selected by another student.", 409);
    }
    throw error;
  }

  // Free up the previously chosen row for other students before claiming
  // the new one - best-effort, same rationale as markChosen below. Shared
  // rows were never locked, so there's nothing to release/mark for them.
  if (previousSheetId && !previousWasShared) {
    await problemStatementService.releaseChosen(
      previousSheetId,
      await campusService.getCampusNameById(previousCampusId)
    );
  }
  if (!isShared) {
    await problemStatementService.markChosen(
      problemStatement,
      student.email,
      await campusService.getCampusNameById(student.campus)
    );
  }

  return recalculateStatus(project);
}

// A student may submit a repository, then change it exactly once
// (repository.changedAt tracks whether that one change has been used).
// Per an explicit product decision, changing the repository permanently
// deletes this project's previously captured commits - a deliberate
// exception to the "commits are immutable" rule elsewhere in this
// codebase, scoped to the owning student's own one-time choice. The
// deletion and the repository update happen in a single transaction so a
// failure can never leave commits deleted without the repository having
// actually changed.
async function submitRepository(project, url, student) {
  const isChange = Boolean(project.repository?.submittedAt);

  if (isChange && project.repository.changedAt) {
    throw new AppError("You have already used your one allowed repository change for this project.", 409);
  }

  const { owner, name, url: canonicalUrl } = githubService.parseRepositoryUrl(url);
  await githubService.verifyRepository(owner, name);

  if (!isChange) {
    project.repository = { url: canonicalUrl, owner, name, submittedAt: new Date() };
    await project.save();
  } else {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const { deletedCount } = await Commit.deleteMany({ project: project._id }, { session });
        project.repository = { url: canonicalUrl, owner, name, submittedAt: new Date(), changedAt: new Date() };
        project.lastSyncedAt = null;
        project.lastSyncStatus = null;
        project.lastSyncError = null;
        await project.save({ session });
        console.log(
          `Repository changed for project ${project._id}: deleted ${deletedCount} previously captured commit(s).`
        );
      });
    } finally {
      await session.endSession();
    }
  }

  await marksPortalService.updateRepositoryLink({
    urn: student.urn,
    name: student.name,
    email: student.email,
    projectType: project.type,
    repoUrl: canonicalUrl,
    campusName: await campusService.getCampusNameById(student.campus),
  });

  return recalculateStatus(project);
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

// Unlike the repository/problem statement fields, this is a plain
// self-reported link with no external verification and no change limit -
// a student may resubmit it as often as needed.
async function submitAiChatHistoryLink(project, url) {
  if (!isValidHttpUrl(url)) {
    throw new AppError("A valid http or https URL is required.", 400);
  }
  project.aiChatHistoryLink = { url, submittedAt: new Date() };
  await project.save();
  return recalculateStatus(project);
}

// Desktop Application / Mobile Application only, optional alongside the
// executable upload. Same rules as the AI chat history link: any http/https
// URL, no external verification, no change limit.
async function submitBuildLink(project, url) {
  if (!EXECUTABLE_EXTENSION_BY_TYPE[project.type]) {
    throw new AppError("Build link submission is not available for this project type.", 400);
  }
  if (!isValidHttpUrl(url)) {
    throw new AppError("A valid http or https URL is required.", 400);
  }
  project.buildLink = { url, submittedAt: new Date() };
  await project.save();
  return recalculateStatus(project);
}

// Major Project only. Same rules as the build link. A teamed Major Project
// calls this against the team's primary project (see
// teamService.submitTeamSubmissionLink).
async function submitSubmissionLink(project, url) {
  if (project.type !== PROJECT_TYPES.MAJOR_PROJECT) {
    throw new AppError("Submission link is only available for Major Project.", 400);
  }
  if (!isValidHttpUrl(url)) {
    throw new AppError("A valid http or https URL is required.", 400);
  }
  project.submissionLink = { url, submittedAt: new Date() };
  await project.save();
  return recalculateStatus(project);
}

// Desktop Application / Mobile Application only, additional to the
// repository requirement. Unlike submitRepository, resubmission is
// unlimited (no changedAt lock) - this is a single current deliverable
// revised freely up to the deadline, not evaluation evidence with a
// change-tracking rule. Extension is checked server-side (not MIME type,
// which browsers/OSes report inconsistently for .dmg/.apk) - the
// authoritative boundary regardless of any frontend pre-check.
async function submitExecutable(project, file) {
  const expectedExt = EXECUTABLE_EXTENSION_BY_TYPE[project.type];
  if (!expectedExt) {
    throw new AppError("Executable submission is not available for this project type.", 400);
  }
  if (!file.originalname.toLowerCase().endsWith(expectedExt)) {
    throw new AppError(`Only ${expectedExt} files are accepted for ${project.type} projects.`, 400);
  }

  const previousGridFsId = project.executable?.gridFsId || null;
  const gridFsId = await fileUploadService.storeFile({
    buffer: file.buffer,
    filename: file.originalname,
    contentType: file.mimetype,
  });

  project.executable = {
    filename: file.originalname,
    contentType: file.mimetype,
    size: file.size,
    gridFsId,
    submittedAt: new Date(),
  };
  await project.save();

  // Delete the superseded file only after the new one is safely stored,
  // so a mid-operation failure never leaves the student with nothing.
  if (previousGridFsId) {
    await fileUploadService.deleteFile(previousGridFsId);
  }

  return recalculateStatus(project);
}

// Admin-only cleanup (Phase 25): fully undoes a repository submission -
// same commit-deletion mechanics as the student's own one-time change
// above, but not gated by "already used their one change," and resets
// changedAt too, so an admin undoing a submission the student didn't
// intend leaves their own one allowed change untouched (a genuinely
// fresh slate, not a submission that silently consumed it for them).
async function clearRepository(project, student) {
  let deletedCount = 0;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const result = await Commit.deleteMany({ project: project._id }, { session });
      deletedCount = result.deletedCount;
      project.repository = { url: null, owner: null, name: null, submittedAt: null, changedAt: null };
      project.lastSyncedAt = null;
      project.lastSyncStatus = null;
      project.lastSyncError = null;
      await project.save({ session });
    });
  } finally {
    await session.endSession();
  }

  console.log(`Admin cleared repository for project ${project._id}: deleted ${deletedCount} commit(s).`);

  if (student.urn) {
    await marksPortalService.clearRepositoryLink({
      urn: student.urn,
      projectType: project.type,
      campusName: await campusService.getCampusNameById(student.campus),
    });
  }

  return recalculateStatus(project);
}

// Admin-only cleanup (Phase 25): full reset of a project slot back to
// pristine "Not Started" - clears the repository (as above) and the
// selected problem statement (releasing it back to "Not Chosen" in the
// sheet, same mechanism as the student's own one-time change). Forces
// status to Not Started directly rather than going through
// recalculateStatus's normal derivation: the sticky "Completed" rule is
// meant to resist automatic downgrades from routine activity, not an
// explicit admin wipe of the whole project.
async function resetProject(project, student) {
  const previousSheetId = project.problemStatement?.sheetId || null;
  const previousCampusId = project.problemStatement?.campus || null;
  const previousWasShared = Boolean(project.problemStatement?.shared);
  const previousExecutableGridFsId = project.executable?.gridFsId || null;
  let deletedCount = 0;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const result = await Commit.deleteMany({ project: project._id }, { session });
      deletedCount = result.deletedCount;
      project.repository = { url: null, owner: null, name: null, submittedAt: null, changedAt: null };
      project.problemStatement = {
        sheetId: null,
        title: null,
        description: null,
        campus: null,
        shared: false,
        selectedAt: null,
        selectedBy: null,
        changedAt: null,
      };
      project.executable = { filename: null, contentType: null, size: null, gridFsId: null, submittedAt: null };
      project.buildLink = { url: null, submittedAt: null };
      project.submissionLink = { url: null, submittedAt: null };
      project.lastSyncedAt = null;
      project.lastSyncStatus = null;
      project.lastSyncError = null;
      project.status = PROJECT_STATUSES.NOT_STARTED;
      await project.save({ session });
    });
  } finally {
    await session.endSession();
  }

  console.log(`Admin reset project ${project._id}: deleted ${deletedCount} commit(s).`);

  if (previousSheetId && !previousWasShared) {
    await problemStatementService.releaseChosen(
      previousSheetId,
      await campusService.getCampusNameById(previousCampusId)
    );
  }
  if (previousExecutableGridFsId) {
    await fileUploadService.deleteFile(previousExecutableGridFsId);
  }
  if (student.urn) {
    await marksPortalService.clearRepositoryLink({
      urn: student.urn,
      projectType: project.type,
      campusName: await campusService.getCampusNameById(student.campus),
    });
  }

  return { project, commitCount: 0 };
}

// Which sheetIds are currently held by projects belonging to the given
// campus. Used to compute a campus-scoped "available problem statements"
// list, since the Sheet's own STATUS column is global and can't represent
// per-campus exclusivity (see selectProblemStatement above). Shared
// problem statements are excluded - they're unlimited, so they should
// never disappear from anyone's list no matter how many have picked them.
async function getChosenSheetIdsForCampus(campusId) {
  return Project.find({
    "problemStatement.campus": campusId,
    "problemStatement.sheetId": { $type: "string" },
    "problemStatement.shared": { $ne: true },
  }).distinct("problemStatement.sheetId");
}

async function listStudentProjects(studentId) {
  await ensureStudentProjects(studentId);

  const projects = await Project.find({ student: studentId });
  projects.sort((a, b) => PROJECT_TYPE_ORDER.indexOf(a.type) - PROJECT_TYPE_ORDER.indexOf(b.type));

  const results = [];
  for (const project of projects) {
    results.push(await recalculateStatus(project));
  }
  return results;
}

module.exports = {
  ensureStudentProjects,
  deriveStatus,
  recalculateStatus,
  selectProblemStatement,
  submitRepository,
  submitAiChatHistoryLink,
  submitExecutable,
  submitBuildLink,
  submitSubmissionLink,
  clearRepository,
  resetProject,
  listStudentProjects,
  getChosenSheetIdsForCampus,
};
