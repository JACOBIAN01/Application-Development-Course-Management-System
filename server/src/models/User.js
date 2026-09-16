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
    passwordHash: { type: String, required: true },
    role: { type: String, enum: Object.values(ROLES), required: true },
    // Mandatory for students (enforced at registration and via the
    // self-service update endpoint, not schema-wide, since teacher/admin
    // accounts are admin/seed-created and have none). Matches viva marks
    // in Google Sheets, which are keyed by URN.
    urn: { type: String, trim: true, uppercase: true },
    // Auto-derived at registration from the student's email domain against
    // active Campus records (see campusService). Not schema-required since
    // teacher/admin accounts aren't scoped to a campus.
    campus: { type: mongoose.Schema.Types.ObjectId, ref: "Campus", default: null },
  },
  { timestamps: true }
);

// Sparse: only enforced among documents where urn is actually set, so
// teacher/admin accounts (no urn) never collide with each other.
userSchema.index({ urn: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("User", userSchema);
