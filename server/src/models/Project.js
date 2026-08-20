const mongoose = require("mongoose");
const { PROJECT_TYPES, PROJECT_STATUSES } = require("../constants");

const projectSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: Object.values(PROJECT_TYPES),
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(PROJECT_STATUSES),
      default: PROJECT_STATUSES.NOT_STARTED,
    },
    // Problem statements live in Google Sheets; only a stable reference and
    // display snapshot are kept here so the dashboard doesn't depend on a
    // live Sheets call for every page load.
    problemStatement: {
      sheetId: { type: String, default: null },
      title: { type: String, default: null },
      description: { type: String, default: null },
      selectedAt: { type: Date, default: null },
      // Null until the student's one allowed change (after the initial
      // selection) has been used. Set once, never cleared.
      changedAt: { type: Date, default: null },
    },
    repository: {
      url: { type: String, default: null },
      owner: { type: String, default: null },
      name: { type: String, default: null },
      submittedAt: { type: Date, default: null },
      // Null until the student's one allowed change (after the initial
      // submission) has been used. Set once, never cleared. A repository
      // change deletes this project's captured commits (see
      // projectService.submitRepository) - an explicit, user-directed
      // exception to the usual "commits are immutable" rule, done once
      // and only at the owning student's own request.
      changedAt: { type: Date, default: null },
    },
    lastSyncedAt: { type: Date, default: null },
    lastSyncStatus: { type: String, enum: ["ok", "error"], default: null },
    lastSyncError: { type: String, default: null },
  },
  { timestamps: true }
);

// A student has exactly one project per type (Major, Minor 1-3).
projectSchema.index({ student: 1, type: 1 }, { unique: true });

// A problem statement is exclusive to one project. Partial index so the
// countless not-yet-selected projects (sheetId: null) don't collide.
projectSchema.index(
  { "problemStatement.sheetId": 1 },
  { unique: true, partialFilterExpression: { "problemStatement.sheetId": { $type: "string" } } }
);

module.exports = mongoose.model("Project", projectSchema);
