const Commit = require("../models/Commit");
const commitSyncService = require("../services/commitSyncService");
const AppError = require("../utils/AppError");

async function getCommitDetail(req, res, next) {
  try {
    const { sha } = req.params;
    const commit = await Commit.findOne({ project: req.project._id, sha });

    if (!commit) {
      throw new AppError("Commit not found.", 404);
    }

    await commitSyncService.hydrateCommitDetail(commit, req.project.repository);

    res.json({
      commit: {
        sha: commit.sha,
        message: commit.message,
        author: commit.author.name,
        committedAt: commit.committedAt,
        url: commit.url,
        additions: commit.additions,
        deletions: commit.deletions,
        filesChanged: commit.filesChanged,
        files: commit.files,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getCommitDetail };
