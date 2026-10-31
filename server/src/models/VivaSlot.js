const mongoose = require("mongoose");

// One instructor-hour, released for one campus. Its 15-minute seats are
// not stored here - a seat exists only as a VivaBooking (slot, seatIndex).
const vivaSlotSchema = new mongoose.Schema(
  {
    instructor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    campus: { type: mongoose.Schema.Types.ObjectId, ref: "Campus", required: true },
    startAt: { type: Date, required: true },
    // Who released it - differs from instructor when an admin releases on
    // an instructor's behalf.
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Bumped inside every booking transaction. MongoDB transactions only
    // conflict when they write the same document, so this is what makes a
    // booking and a concurrent slot delete collide instead of both
    // committing (which would leave a booking on a deleted slot).
    revision: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// An instructor can't hold two slots in the same hour, for any campus.
vivaSlotSchema.index({ instructor: 1, startAt: 1 }, { unique: true });
vivaSlotSchema.index({ campus: 1, startAt: 1 });

module.exports = mongoose.model("VivaSlot", vivaSlotSchema);
