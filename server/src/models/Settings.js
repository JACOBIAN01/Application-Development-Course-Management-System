const mongoose = require("mongoose");
const { SYNC_FREQUENCIES } = require("../constants");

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
    // Admin-configured submission deadline per project type, applying to
    // every student's project of that type. Informational only - not
    // enforced server-side against late submissions. Named fields (not a
    // generic map) to match how problemStatement/repository/etc. are
    // modeled elsewhere - the 4 project types are a closed, fixed set.
    deadlines: {
      majorProject: { type: Date, default: null },
      minorProject1: { type: Date, default: null },
      minorProject2: { type: Date, default: null },
      minorProject3: { type: Date, default: null },
    },
    // Per-campus overrides of `deadlines` above. Campuses are admin-managed
    // and open-ended (unlike the fixed 4 project types), so this is a Map
    // keyed by campus id rather than named fields. A campus with no entry,
    // or a field left null within its entry, falls back to the matching
    // `deadlines` value - see settingsService.resolveDeadlinesForCampus.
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
  },
  { timestamps: true }
);

module.exports = mongoose.model("Settings", settingsSchema);
