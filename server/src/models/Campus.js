const mongoose = require("mongoose");

// Admin-managed reference data: which campuses exist and which email
// domain auto-assigns a registering student to each. Not a fixed enum -
// admins can add campuses beyond the initial two over time.
const campusSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    emailDomain: { type: String, required: true, trim: true, lowercase: true, unique: true },
    // Inactive campuses are excluded from registration matching but keep
    // their existing students' assignments intact (soft delete).
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Campus", campusSchema);
