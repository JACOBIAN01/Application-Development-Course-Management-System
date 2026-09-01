const projectService = require("../services/projectService");
const githubService = require("../services/githubService");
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
          canChange: !project.problemStatement.changedAt,
        }
      : null,
    repository: project.repository?.submittedAt
      ? {
          url: project.repository.url,
          submittedAt: project.repository.submittedAt,
          canChange: !project.repository.changedAt,
        }
      : null,
    aiChatHistoryLink: project.aiChatHistoryLink?.submittedAt
      ? { url: project.aiChatHistoryLink.url, submittedAt: project.aiChatHistoryLink.submittedAt }
      : null,
    lastSyncedAt: project.lastSyncedAt,
    lastSyncStatus: project.lastSyncStatus,
    lastSyncError: project.lastSyncStatus === "error" ? project.lastSyncError : null,
    commitCount,
  };
}

function toPublicStudent(student) {
  return {
    id: student._id,
    name: student.name,
    email: student.email,
    urn: student.urn || null,
    campus: student.campus?.name || null,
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
    await project.populate({ path: "student", select: "name email urn campus", populate: { path: "campus", select: "name" } });
    res.json({ project: toPublicProject(project, commitCount), student: toPublicStudent(project.student) });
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

    const { project, commitCount } = await projectService.submitRepository(req.project, url, req.user);
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function submitAiChatHistoryLink(req, res, next) {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      throw new AppError("An AI chat history link is required.", 400);
    }

    const { project, commitCount } = await projectService.submitAiChatHistoryLink(req.project, url);
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

// Read-only check: parses and verifies a candidate repository URL against
// GitHub without persisting anything, so the frontend can confirm
// accessibility (and that it's public) before the student commits to
// submitting or changing it.
async function verifyRepository(req, res, next) {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      throw new AppError("A repository URL is required.", 400);
    }

    const { owner, name, url: canonicalUrl } = githubService.parseRepositoryUrl(url);
    const repo = await githubService.verifyRepository(owner, name);

    if (repo.private) {
      throw new AppError("This repository is private. It must be public.", 400);
    }

    res.json({
      repository: {
        url: canonicalUrl,
        owner,
        name,
        fullName: repo.full_name,
        description: repo.description || null,
        defaultBranch: repo.default_branch || null,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listMyProjects,
  getProject,
  selectProblemStatement,
  submitRepository,
  submitAiChatHistoryLink,
  verifyRepository,
  toPublicProject,
};
