const mongoose = require("mongoose");
const { ROLES } = require("../constants");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // Absent for a Google Sign-In-created account, which authenticates via
    // Google only (see authService.authenticate/findOrCreateFromGoogle).
    passwordHash: { type: String, default: null },
    role: { type: String, enum: Object.values(ROLES), required: true },
    // Google's stable account id ("sub" claim), set the first time this
    // account signs in with Google - either at creation, or linked onto a
    // pre-existing password account the first time they use the same
    // email with Google (see authService.findOrCreateFromGoogle). No
    // `default` (matching `urn` below) - a password-only account must
    // leave this genuinely absent, not explicitly null, since the sparse
    // unique index below only skips documents where the field is absent,
    // not ones where it's present with a null value.
    googleId: { type: String },
    // Mandatory for students (enforced at registration and via the
    // self-service update endpoint, not schema-wide, since teacher/admin
    // accounts are admin/seed-created and have none). Matches viva marks
    // in Google Sheets, which are keyed by URN.
    urn: { type: String, trim: true, uppercase: true },
    // Auto-derived at registration from the student's email domain against
    // active Campus records (see campusService). Not schema-required since
    // teacher/admin accounts aren't scoped to a campus.
    campus: { type: mongoose.Schema.Types.ObjectId, ref: "Campus", default: null },
    // Staff only: the instructor's own Google Meet room, used for every viva
    // slot they hold. Only ever sent to a booked student inside their join
    // window (see vivaSlotService.getMyVivaStatus).
    vivaMeetLink: { type: String, trim: true, default: null },
  },
  { timestamps: true }
);

// Sparse: only enforced among documents where urn is actually set, so
// teacher/admin accounts (no urn) never collide with each other.
userSchema.index({ urn: 1 }, { unique: true, sparse: true });

// Sparse: only enforced among documents where googleId is actually set,
// so password-only accounts (no googleId) never collide with each other.
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("User", userSchema);
