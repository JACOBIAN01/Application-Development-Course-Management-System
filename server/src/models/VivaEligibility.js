const mongoose = require("mongoose");

// Staff-managed list of students allowed to book a viva seat.
const vivaEligibilitySchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Bumped inside every booking transaction so a booking and a
    // concurrent eligibility removal conflict (see VivaSlot.revision).
    revision: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("VivaEligibility", vivaEligibilitySchema);
