const mongoose = require("mongoose");
const { TEAM_STATUSES } = require("../constants");

// A Major Project team, for campuses configured as "group" mode (see
// Settings.majorProjectTeamConfig / settingsService.resolveMajorProjectConfigForCampus).
// Teams are formed entirely by course staff via the Group Project
// MasterSheet (see teamRosterService.syncTeamsFromSheet) - a team only
// ever exists already fully formed (status "active"), there is no
// student-facing formation flow.
//
// The repository and its captured commits are NOT duplicated here - they
// live entirely on `primaryProject` (one of the members' own Project
// docs, chosen at formation time). This team doc only tracks membership,
// the sheet's Group Name (the stable key tying this doc to a sheet row),
// and which Project doc is the source of truth - see
// commitSyncService.js and teamService.resolveDisplayContext for how a
// non-primary member's dashboard reads through to `primaryProject`.
const teamSchema = new mongoose.Schema(
  {
    // The sheet's Group Name column - the stable natural key a sync run
    // matches against to decide "update this team" vs "create a new one".
    // Null for any team formed under the old (removed) invite/accept flow
    // that predates this field - left alone by the sparse index below so
    // it never collides with a real synced team.
    groupName: { type: String, default: null },
    campus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Campus",
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(TEAM_STATUSES),
      default: TEAM_STATUSES.ACTIVE,
    },
    members: {
      type: [
        {
          student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
          joinedAt: { type: Date, default: Date.now },
          // Student-entered (see teamService.updateMyGithubUsername),
          // verified against GitHub before being accepted. Used to
          // attribute each captured commit to the actual author rather
          // than always crediting primaryProject's owner - see
          // commitSyncService.syncProjectCommits's memberLookup param.
          githubUsername: { type: String, default: null },
        },
      ],
      default: [],
      _id: false,
    },
    // The Project doc that owns the shared repository field and the real
    // Commit rows. Chosen at formation time by teamRosterService (the
    // member who already had a repository submission wins, so existing
    // commits are never re-synced or moved); reassigned by
    // teamService.dissolveTeam if that member is later removed.
    primaryProject: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    // Rubric-shaped marks - `components` keys match Settings.majorProjectRubric
    // entries' `key` at the time they were entered; a removed rubric
    // component's leftover key is best-effort cleaned up (see
    // teamRosterService.removeRubricComponent) but harmless if it lingers.
    // Populated by the sheet sync AND directly editable in-app by
    // admin/teacher (teamService.updateTeamMarks) - see the Marks section
    // of docs/product-requirements.md for the two-way sync rules.
    marks: {
      components: {
        type: Map,
        of: { type: Number, default: null },
        default: () => new Map(),
      },
      final: { type: Number, default: null },
    },
    dissolvedAt: { type: Date, default: null },
    dissolvedReason: { type: String, default: null },
  },
  { timestamps: true }
);

// Partial: only active teams with an actual (string) groupName are
// indexed, so any team predating this field (surviving from the old
// invite/accept flow, `groupName: null`) is excluded entirely rather than
// colliding with every other null-groupName document under a naive
// sparse/unique combination - same $type:"string" exclusion pattern as
// Project's problemStatement partial index.
teamSchema.index(
  { groupName: 1 },
  {
    unique: true,
    partialFilterExpression: { status: TEAM_STATUSES.ACTIVE, groupName: { $type: "string" } },
  }
);
teamSchema.index({ campus: 1, status: 1 });

module.exports = mongoose.model("Team", teamSchema);
