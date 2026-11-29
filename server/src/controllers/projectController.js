const projectService = require("../services/projectService");
const teamService = require("../services/teamService");
const teamRosterService = require("../services/teamRosterService");
const githubService = require("../services/githubService");
const fileUploadService = require("../services/fileUploadService");
const AppError = require("../utils/AppError");
const { PROJECT_TYPES, PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS } = require("../constants");

function nextProblemStatementChangeAt(selectedAt) {
  const availableAt = new Date(selectedAt.getTime() + PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS);
  return availableAt > new Date() ? availableAt : null;
}

// `displaySource` defaults to `project` itself, and `team` defaults to
// null, so every existing caller (Minor Projects, Individual-mode Major
// Projects) gets byte-identical output to before. Only a teamed Major
// Project passes a non-default `displaySource`/`team` (see
// teamService.resolveDisplayContext) - the repository/status/sync fields
// below then reflect the team's shared state (which, for the non-primary
// member, lives on their teammate's own Project doc) while `id`/`type`
// always stay this project's own.
function toPublicProject(
  project,
  commitCount,
  { displaySource = project, team = null, pendingGroup = null, viewerId = null } = {}
) {
  // A team's problem statement is one shared record on the primary Project
  // (see teamService.selectTeamProblemStatement). Only the teammate who
  // selected it sees Change (subject to the cooldown); everyone else sees
  // it read-only.
  const problemStatement = displaySource.problemStatement;
  const selectorId = String(problemStatement?.selectedBy || displaySource.student?._id || displaySource.student);
  const viewerMayChange = !team || (viewerId && selectorId === String(viewerId));
  return {
    id: project._id,
    type: project.type,
    status: displaySource.status,
    problemStatement: problemStatement?.selectedAt
      ? {
          title: problemStatement.title,
          description: problemStatement.description,
          selectedAt: problemStatement.selectedAt,
          canChange: Boolean(viewerMayChange),
          // Null once the cooldown has elapsed; the backend enforces it.
          nextChangeAt: nextProblemStatementChangeAt(problemStatement.selectedAt),
          selectedBy: problemStatement.history?.at(-1)?.selectedByName || null,
          history: (problemStatement.history || []).map((entry) => ({
            title: entry.title,
            selectedBy: entry.selectedByName,
            selectedAt: entry.selectedAt,
          })),
        }
      : null,
    repository: displaySource.repository?.submittedAt
      ? {
          url: displaySource.repository.url,
          submittedAt: displaySource.repository.submittedAt,
          canChange: !displaySource.repository.changedAt,
        }
      : null,
    aiChatHistoryLink: project.aiChatHistoryLink?.submittedAt
      ? { url: project.aiChatHistoryLink.url, submittedAt: project.aiChatHistoryLink.submittedAt }
      : null,
    executable: project.executable?.submittedAt
      ? {
          filename: project.executable.filename,
          size: project.executable.size,
          submittedAt: project.executable.submittedAt,
        }
      : null,
    buildLink: project.buildLink?.submittedAt
      ? { url: project.buildLink.url, submittedAt: project.buildLink.submittedAt }
      : null,
    submissionLink: displaySource.submissionLink?.submittedAt
      ? { url: displaySource.submissionLink.url, submittedAt: displaySource.submissionLink.submittedAt }
      : null,
    lastSyncedAt: displaySource.lastSyncedAt,
    lastSyncStatus: displaySource.lastSyncStatus,
    lastSyncError: displaySource.lastSyncStatus === "error" ? displaySource.lastSyncError : null,
    commitCount,
    team: team
      ? {
          id: team._id,
          members: team.members.map((entry) => ({
            id: entry.student._id,
            name: entry.student.name,
            email: entry.student.email,
            githubUsername: entry.githubUsername || null,
          })),
        }
      : null,
    pendingGroup,
  };
}

// `urn` identifies which student's sheet row to check for a pending
// (not-yet-fully-registered) group - only relevant for a teamless Major
// Project, since Minor Projects and Individual-mode Major Projects never
// appear in the Group Project MasterSheet at all.
async function toPublicProjectWithTeamContext(project, commitCount, urn, viewerId) {
  const { displaySource, commitCount: effectiveCommitCount, team } = await teamService.resolveDisplayContext(
    project,
    commitCount
  );

  let pendingGroup = null;
  if (!team && urn && project.type === PROJECT_TYPES.MAJOR_PROJECT) {
    pendingGroup = await teamRosterService.getPendingGroupStatus(urn);
  }

  return toPublicProject(project, effectiveCommitCount, { displaySource, team, pendingGroup, viewerId });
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
    const projects = await Promise.all(
      results.map(({ project, commitCount }) => toPublicProjectWithTeamContext(project, commitCount, req.user.urn, req.user._id))
    );
    res.json({ projects });
  } catch (error) {
    next(error);
  }
}

async function getProject(req, res, next) {
  try {
    const { project, commitCount } = await projectService.recalculateStatus(req.project);
    await project.populate({ path: "student", select: "name email urn campus", populate: { path: "campus", select: "name" } });
    const publicProject = await toPublicProjectWithTeamContext(project, commitCount, project.student.urn, req.user._id);
    res.json({ project: publicProject, student: toPublicStudent(project.student) });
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

    // A teamed Major Project shares one problem statement across the team,
    // so the pick is made against the team, not this member's own Project.
    const team = await teamService.getActiveTeamForProject(req.project);
    if (team) {
      await teamService.selectTeamProblemStatement(team, sheetId, req.user);
      const { commitCount } = await projectService.recalculateStatus(req.project);
      const publicProject = await toPublicProjectWithTeamContext(req.project, commitCount, undefined, req.user._id);
      return res.json({ project: publicProject });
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
    if (req.project.team) {
      throw new AppError("This is a team project. Submit the repository from your team page instead.", 409);
    }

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

async function submitBuildLink(req, res, next) {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      throw new AppError("A build link is required.", 400);
    }

    const { project, commitCount } = await projectService.submitBuildLink(req.project, url);
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function submitSubmissionLink(req, res, next) {
  try {
    const { url } = req.body;
    if (!url || typeof url !== "string") {
      throw new AppError("A submission link is required.", 400);
    }

    // A teamed Major Project shares one link across the team, stored on the
    // team's primary project.
    const team = await teamService.getActiveTeamForProject(req.project);
    if (team) {
      await teamService.submitTeamSubmissionLink(team, url, req.user);
      const { commitCount } = await projectService.recalculateStatus(req.project);
      const publicProject = await toPublicProjectWithTeamContext(req.project, commitCount, undefined, req.user._id);
      return res.json({ project: publicProject });
    }

    const { project, commitCount } = await projectService.submitSubmissionLink(req.project, url);
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function submitExecutable(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError("A file is required.", 400);
    }

    const { project, commitCount } = await projectService.submitExecutable(req.project, req.file);
    res.json({ project: toPublicProject(project, commitCount) });
  } catch (error) {
    next(error);
  }
}

async function downloadExecutable(req, res, next) {
  try {
    if (!req.project.executable?.assetId) {
      throw new AppError("No executable has been submitted yet.", 404);
    }

    // Open the stream before setting headers, so a storage failure still
    // returns a normal JSON error instead of a broken attachment.
    const stream = await fileUploadService.openDownloadStream(req.project.executable.assetId);

    res.set({
      "Content-Type": req.project.executable.contentType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${req.project.executable.filename}"`,
    });
    if (req.project.executable.size) {
      res.set("Content-Length", String(req.project.executable.size));
    }

    // Headers are already sent by the time a mid-download error can occur,
    // so the only safe response is to end the connection.
    stream.on("error", (error) => {
      console.error("Build download interrupted:", error.message);
      res.destroy();
    });
    stream.pipe(res);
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

    const repository = await githubService.verifyRepositoryUrl(url);
    res.json({ repository });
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
  submitExecutable,
  submitBuildLink,
  submitSubmissionLink,
  downloadExecutable,
  verifyRepository,
  toPublicProject,
  toPublicProjectWithTeamContext,
};
