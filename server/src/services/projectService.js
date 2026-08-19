const Project = require("../models/Project");
const Commit = require("../models/Commit");
const { PROJECT_TYPES, PROJECT_STATUSES } = require("../constants");
const AppError = require("../utils/AppError");
const problemStatementService = require("./problemStatementService");
const githubService = require("./githubService");

// A student always has exactly one project per type. Called after
// registration, and defensively before listing projects, so a student
// never ends up missing a slot.
async function ensureStudentProjects(studentId) {
  const existing = await Project.find({ student: studentId }).select("type");
  const existingTypes = new Set(existing.map((p) => p.type));
  const missingTypes = Object.values(PROJECT_TYPES).filter((type) => !existingTypes.has(type));

  if (missingTypes.length === 0) {
    return;
  }

  await Project.insertMany(
    missingTypes.map((type) => ({ student: studentId, type })),
    { ordered: false }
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

// One-time selection: a project keeps its problem statement once chosen.
// Changing it later isn't a documented requirement, so it's out of scope
// here rather than assumed.
async function selectProblemStatement(project, sheetId, student) {
  if (project.problemStatement?.sheetId) {
    throw new AppError("A problem statement has already been selected for this project.", 409);
  }

  const problemStatement = await problemStatementService.findBySheetId(sheetId);
  if (problemStatement.status === problemStatementService.CHOSEN) {
    throw new AppError("This problem statement has already been selected by another student.", 409);
  }

  project.problemStatement = {
    sheetId: problemStatement.sheetId,
    title: problemStatement.title,
    description: problemStatement.description,
    selectedAt: new Date(),
  };

  try {
    await project.save();
  } catch (error) {
    // The partial unique index on problemStatement.sheetId is the real
    // concurrency guard: two students racing on the same sheet row can both
    // pass the check above, but only one save() here can win.
    if (error.code === 11000) {
      throw new AppError("This problem statement has already been selected by another student.", 409);
    }
    throw error;
  }

  await problemStatementService.markChosen(problemStatement, student.email);

  return recalculateStatus(project);
}

// One-time submission, same reasoning as selectProblemStatement: changing
// a repository after commits have started syncing against it isn't a
// documented requirement, so it's kept simple rather than assumed.
async function submitRepository(project, url) {
  if (project.repository?.submittedAt) {
    throw new AppError("A repository has already been submitted for this project.", 409);
  }

  const { owner, name, url: canonicalUrl } = githubService.parseRepositoryUrl(url);
  await githubService.verifyRepository(owner, name);

  project.repository = { url: canonicalUrl, owner, name, submittedAt: new Date() };
  await project.save();

  return recalculateStatus(project);
}

async function listStudentProjects(studentId) {
  await ensureStudentProjects(studentId);

  const projects = await Project.find({ student: studentId }).sort({ type: 1 });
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
  listStudentProjects,
};
