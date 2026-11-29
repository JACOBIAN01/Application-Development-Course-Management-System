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
      // Snapshot of the selecting student's campus at selection time - not
      // re-derived if that student's own campus is later reassigned. This
      // is what makes a problem statement exclusive per campus rather than
      // globally (see the compound index below), and is treated as
      // immutable historical evidence, like the rest of this snapshot.
      campus: { type: mongoose.Schema.Types.ObjectId, ref: "Campus", default: null },
      // Snapshot of whether this was an admin-designated "Shared" problem
      // statement at selection time (see problemStatementService.SHARED) -
      // selectable by unlimited students, exempted from the exclusivity
      // index below. Restricted to Minor Project types at the selection
      // boundary (projectService.selectProblemStatement).
      shared: { type: Boolean, default: false },
      selectedAt: { type: Date, default: null },
      // The student who made the (latest) selection. For a team's shared
      // problem statement (stored on Team.primaryProject) this is the
      // only teammate allowed to change it; absent on older records,
      // where the project's owner is treated as the selector.
      selectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      // When the statement was last changed (null if never changed).
      // Informational only - changes are unlimited, throttled by a
      // cooldown measured from selectedAt.
      changedAt: { type: Date, default: null },
      // Append-only log of every selection, for display. One entry per
      // selection (the cooldown bounds its growth). selectedByName is a
      // snapshot so the log stays readable if the account changes.
      // Absent on selections made before the log existed.
      history: {
        type: [
          {
            _id: false,
            sheetId: { type: String, required: true },
            title: { type: String, required: true },
            selectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
            selectedByName: { type: String, default: null },
            selectedAt: { type: Date, required: true },
          },
        ],
        default: [],
      },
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
    aiChatHistoryLink: {
      url: { type: String, default: null },
      submittedAt: { type: Date, default: null },
    },
    // Desktop Application / Mobile Application only: the submitted
    // executable (.dmg / .apk), stored as a GitHub release asset (see
    // fileUploadService). Unlike repository/problemStatement, resubmission
    // is unlimited (no changedAt) - it's a single current deliverable, not
    // evaluation evidence with a change-tracking rule attached.
    executable: {
      filename: { type: String, default: null },
      contentType: { type: String, default: null },
      size: { type: Number, default: null },
      assetId: { type: Number, default: null },
      submittedAt: { type: Date, default: null },
    },
    // Desktop Application / Mobile Application only: an optional link to the
    // build hosted elsewhere (e.g. Google Drive), alongside the executable
    // upload. Like aiChatHistoryLink, resubmission is unlimited.
    buildLink: {
      url: { type: String, default: null },
      submittedAt: { type: Date, default: null },
    },
    // Major Project only: a link to the team's/student's deliverables (e.g. a
    // Google Drive folder). For a teamed Major Project only the team's
    // primaryProject value is authoritative, like `repository`.
    submissionLink: {
      url: { type: String, default: null },
      submittedAt: { type: Date, default: null },
    },
    lastSyncedAt: { type: Date, default: null },
    lastSyncStatus: { type: String, enum: ["ok", "error"], default: null },
    lastSyncError: { type: String, default: null },
    // Major Project only, and only on campuses configured for "group" mode
    // (see Settings.majorProjectTeamConfig): set once a staff-formed team
    // including this student is synced in (see
    // teamRosterService.syncTeamsFromSheet). While set, this project's own
    // `repository` field is only authoritative if it is also the team's
    // `primaryProject` - otherwise the team's primary project is the
    // source of truth and this field is left unused. Null for every Minor
    // Project and for Individual-mode Major Projects.
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      default: null,
    },
  },
  { timestamps: true }
);

// A student has exactly one project per type (Major, Minor 1-3).
projectSchema.index({ student: 1, type: 1 }, { unique: true });

// A problem statement is exclusive to one project per campus - the same
// sheet row may be held by one project per campus at a time, but not
// twice within the same campus. Partial index so the countless
// not-yet-selected projects (sheetId: null) don't collide, and so that
// admin-designated "Shared" problem statements (unlimited picks) are
// excluded from the index entirely rather than colliding with each other.
projectSchema.index(
  { "problemStatement.sheetId": 1, "problemStatement.campus": 1 },
  {
    unique: true,
    // $ne isn't allowed in a partial index filter - $eq: false is the
    // supported equivalent, given `shared` always has an explicit boolean
    // value (schema default false, backfilled onto pre-existing records).
    partialFilterExpression: {
      "problemStatement.sheetId": { $type: "string" },
      "problemStatement.shared": { $eq: false },
    },
  }
);

module.exports = mongoose.model("Project", projectSchema);
