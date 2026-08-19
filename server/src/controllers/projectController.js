const projectService = require("../services/projectService");
const AppError = require("../utils/AppError");

function toPublicProject(project, commitCount) {
  return {
    id: project._id,
    type: project.type,
    status: project.status,
    problemStatement: project.problemStatement?.selectedAt
      ? {
          title: project.problemStatement.title,
          description: project.problemStatement.description,
          selectedAt: project.problemStatement.selectedAt,
        }
      : null,
    repository: project.repository?.submittedAt
      ? { url: project.repository.url, submittedAt: project.repository.submittedAt }
      : null,
    lastSyncedAt: project.lastSyncedAt,
    lastSyncStatus: project.lastSyncStatus,
    lastSyncError: project.lastSyncStatus === "error" ? project.lastSyncError : null,
    commitCount,
  };
}

async function listMyProjects(req, res, next) {
  try {
    const results = await projectService.listStudentProjects(req.user._id);
    res.json({
      projects: results.map(({ project, commitCount }) => toPublicProject(project, commitCount)),
    });
  } catch (error) {
    next(error);
  }
}

async function getProject(req, res, next) {
  try {
    const { project, commitCount } = await projectService.recalculateStatus(req.project);
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function selectProblemStatement(req, res, next) {
  try {
    const { sheetId } = req.body;
    if (!sheetId || typeof sheetId !== "string") {
      throw new AppError("A problem statement must be specified.", 400);
    }

    const { project, commitCount } = await projectService.selectProblemStatement(
      req.project,
      sheetId,
      req.user
    );
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function submitRepository(req, res, next) {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      throw new AppError("A repository URL is required.", 400);
    }

    const { project, commitCount } = await projectService.submitRepository(req.project, url);
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

module.exports = { listMyProjects, getProject, selectProblemStatement, submitRepository, toPublicProject };
