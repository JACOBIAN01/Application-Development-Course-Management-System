const projectService = require("../services/projectService");

function toPublicProject(project, commitCount) {
  return {
    id: project._id,
    type: project.type,
    status: project.status,
    problemStatement: project.problemStatement?.selectedAt
      ? { title: project.problemStatement.title, selectedAt: project.problemStatement.selectedAt }
      : null,
    repository: project.repository?.submittedAt
      ? { url: project.repository.url, submittedAt: project.repository.submittedAt }
      : null,
    lastSyncedAt: project.lastSyncedAt,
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

module.exports = { listMyProjects, getProject };
