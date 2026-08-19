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
    // Required for students (enforced at registration, not schema-wide,
    // since teacher/admin accounts are admin/seed-created and have none).
    // Matches viva marks in Google Sheets, which are keyed by URN.
    urn: { type: String, trim: true },
  },
  { timestamps: true }
);

// Sparse: only enforced among documents where urn is actually set, so
// teacher/admin accounts (no urn) never collide with each other.
userSchema.index({ urn: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("User", userSchema);
