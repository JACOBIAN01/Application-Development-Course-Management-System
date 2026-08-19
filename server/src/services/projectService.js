const Project = require("../models/Project");
const Commit = require("../models/Commit");
const { PROJECT_TYPES, PROJECT_STATUSES } = require("../constants");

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
  listStudentProjects,
};
