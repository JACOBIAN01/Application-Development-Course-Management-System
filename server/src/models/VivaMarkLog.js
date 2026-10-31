const mongoose = require("mongoose");

// Audit trail for viva marks entered through the app. The mark itself
// lives only in the Viva Marks sheet; this records who changed it, when,
// and from what, since the sheet keeps no such history.
const vivaMarkLogSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    urn: { type: String, required: true },
    campus: { type: mongoose.Schema.Types.ObjectId, ref: "Campus", default: null },
    oldValue: { type: Number, default: null },
    newValue: { type: Number, default: null },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

vivaMarkLogSchema.index({ student: 1, createdAt: -1 });

module.exports = mongoose.model("VivaMarkLog", vivaMarkLogSchema);
