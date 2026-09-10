const mongoose = require("mongoose");

// One file's diff within a commit. Patches are fetched and cached lazily
// (see commitSyncService.hydrateCommitDetail) - not every commit is ever
// inspected in detail, so fetching this for all of them at sync time would
// waste API calls and storage.
const fileChangeSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    status: { type: String, default: null },
    additions: { type: Number, default: 0 },
    deletions: { type: Number, default: 0 },
    patch: { type: String, default: null },
  },
  { _id: false }
);

const commitSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    sha: { type: String, required: true },
    message: { type: String, required: true },
    author: {
      name: { type: String, required: true },
      email: { type: String, default: null },
      // The commit's resolved GitHub account (GitHub's `author.login`),
      // distinct from the free-text git name/email above - null if GitHub
      // couldn't resolve one (e.g. the commit's git email isn't linked to
      // any GitHub account). Used at sync time to attribute a shared team
      // repo's commits to the actual team member who authored them - see
      // commitSyncService.syncProjectCommits's memberLookup param.
      login: { type: String, default: null },
    },
    committedAt: { type: Date, required: true },
    url: { type: String, required: true },
    filesChanged: { type: Number, default: 0 },
    additions: { type: Number, default: 0 },
    deletions: { type: Number, default: 0 },
    syncedAt: { type: Date, required: true, default: Date.now },
    files: { type: [fileChangeSchema], default: [] },
    // Set once the per-file diffs have been successfully fetched and
    // cached. Null means "not yet hydrated" - a failed fetch leaves this
    // null so a later request can retry, rather than being stuck forever.
    detailFetchedAt: { type: Date, default: null },
  },
  // Captured commits are immutable historical evaluation evidence, so there
  // is no updatedAt — records are only ever created, never modified.
  { timestamps: { createdAt: true, updatedAt: false } }
);

// SHA is unique within a project; prevents duplicate commits from repeated syncs.
commitSchema.index({ project: 1, sha: 1 }, { unique: true });

module.exports = mongoose.model("Commit", commitSchema);
