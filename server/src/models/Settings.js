const mongoose = require("mongoose");
const { SYNC_FREQUENCIES, MAJOR_PROJECT_MODES } = require("../constants");

// Shared shape for every capstone (ASD/ISD/DE) rubric list below - same
// {key, label, maxMarks, order} contract as majorProjectRubric.
const capstoneRubricComponentSchema = {
  key: String,
  label: String,
  maxMarks: { type: Number, default: null },
  order: Number,
};

// Application-wide configuration. Intended to be a singleton document,
// managed via findOneAndUpdate upsert at the service layer.
const settingsSchema = new mongoose.Schema(
  {
    syncFrequency: {
      type: String,
      enum: Object.values(SYNC_FREQUENCIES),
      default: SYNC_FREQUENCIES.ONCE_PER_WEEK,
    },
    // Snapshot of the most recent sync sweep, whether triggered by the
    // hourly automatic scheduler or an admin's manual "Sync Now". Purely
    // informational - not used to decide when the next sweep runs.
    lastSweep: {
      ranAt: { type: Date, default: null },
      projectsChecked: { type: Number, default: 0 },
      synced: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      forced: { type: Boolean, default: false },
    },
    // Admin-configured submission deadline per project type, per campus.
    // There is no platform-wide default - a campus with no entry here (or
    // a project type left null within its entry) simply has no deadline.
    // Campuses are admin-managed and open-ended, so this is a Map keyed by
    // campus id rather than named fields - see
    // settingsService.resolveDeadlinesForCampus.
    campusDeadlines: {
      type: Map,
      of: new mongoose.Schema(
        {
          majorProject: { type: Date, default: null },
          minorProject1: { type: Date, default: null },
          minorProject2: { type: Date, default: null },
          minorProject3: { type: Date, default: null },
        },
        { _id: false }
      ),
      default: () => new Map(),
    },
    // Global default for whether Major Project is a solo submission or a
    // staff-formed team. Individual to match today's behavior everywhere;
    // a campus is switched to Group via an override entry below.
    defaultMajorProjectMode: {
      type: String,
      enum: Object.values(MAJOR_PROJECT_MODES),
      default: MAJOR_PROJECT_MODES.INDIVIDUAL,
    },
    // `defaultMajorTeamSize` is the actual fixed team size teamRosterService
    // forms teams at (how many of the Group Project MasterSheet's 3 member
    // column groups are required to be filled - the sheet has exactly 3,
    // so this is bounded to 1-3, not a fully free-form size). `min`/`max`
    // are separate, simpler bounds an admin can set alongside it (e.g. to
    // document/enforce an allowed range) - kept intentionally uncoupled
    // from `teamSize` beyond the sanity check in
    // settingsService.updateMajorProjectConfig (min <= teamSize <= max
    // when more than one of the three is set).
    defaultMajorTeamSize: { type: Number, default: 3 },
    defaultMajorTeamMinSize: { type: Number, default: null },
    defaultMajorTeamMaxSize: { type: Number, default: null },
    // Per-campus override of the four fields above, same Map-keyed-by-
    // campus-id pattern as campusDeadlines. A campus with no entry, or a
    // field left null within its entry, falls back to the matching
    // `default...` value - see settingsService.resolveMajorProjectConfigForCampus.
    majorProjectTeamConfig: {
      type: Map,
      of: new mongoose.Schema(
        {
          mode: { type: String, enum: Object.values(MAJOR_PROJECT_MODES), default: null },
          teamSize: { type: Number, default: null },
          minTeamSize: { type: Number, default: null },
          maxTeamSize: { type: Number, default: null },
        },
        { _id: false }
      ),
      default: () => new Map(),
    },
    // Admin-configurable Major Project marking rubric (see
    // teamRosterService.addRubricComponent/removeRubricComponent) - a
    // single global list, course-wide rather than per-campus. Each
    // component's `key` also names its entry in Team.marks.components,
    // and its position here always mirrors that component's column in the
    // Group Project MasterSheet.
    majorProjectRubric: {
      type: [
        {
          key: { type: String, required: true },
          label: { type: String, required: true },
          maxMarks: { type: Number, default: null },
          order: { type: Number, required: true },
        },
      ],
      default: [],
      _id: false,
    },
    // Per-subject capstone rubrics (ASD/ISD/DE) - see CapstoneMark and
    // capstoneMarkService/settingsService's capstone-rubric helpers.
    // Named fields, not a Map: unlike campusDeadlines/majorProjectTeamConfig
    // (an open-ended admin-managed campus set), ASD/ISD/DE is a fixed,
    // closed set of exactly 3 subjects that the service/UI layers
    // reference explicitly and treat differently (DE has conditional
    // sub-rubric selection + server-computed averaging; ASD/ISD don't) -
    // same reasoning already implicit in majorProjectRubric itself being a
    // plain array, not a Map entry. Purely additive alongside
    // majorProjectRubric, which stays untouched.
    asdRubric: { type: [capstoneRubricComponentSchema], default: [], _id: false },
    isdRubric: { type: [capstoneRubricComponentSchema], default: [], _id: false },
    deRubric: {
      rdbms: { type: [capstoneRubricComponentSchema], default: [], _id: false },
      orm: { type: [capstoneRubricComponentSchema], default: [], _id: false },
      mongodb: { type: [capstoneRubricComponentSchema], default: [], _id: false },
    },
    // Snapshot of the most recent manual "Sync Teams" run - same
    // purely-informational role as `lastSweep` above.
    lastTeamSync: {
      ranAt: { type: Date, default: null },
      rowsProcessed: { type: Number, default: 0 },
      teamsCreated: { type: Number, default: 0 },
      teamsUpdated: { type: Number, default: 0 },
      errors: {
        type: [{ row: Number, groupName: String, message: String }],
        default: [],
        _id: false,
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Settings", settingsSchema);
