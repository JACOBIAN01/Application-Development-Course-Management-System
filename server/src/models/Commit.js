const mongoose = require("mongoose");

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
    },
    committedAt: { type: Date, required: true },
    url: { type: String, required: true },
    filesChanged: { type: Number, default: 0 },
    additions: { type: Number, default: 0 },
    deletions: { type: Number, default: 0 },
    syncedAt: { type: Date, required: true, default: Date.now },
    codeSnippet: { type: String, default: null },
  },
  // Captured commits are immutable historical evaluation evidence, so there
  // is no updatedAt — records are only ever created, never modified.
  { timestamps: { createdAt: true, updatedAt: false } }
);

// SHA is unique within a project; prevents duplicate commits from repeated syncs.
commitSchema.index({ project: 1, sha: 1 }, { unique: true });

module.exports = mongoose.model("Commit", commitSchema);
