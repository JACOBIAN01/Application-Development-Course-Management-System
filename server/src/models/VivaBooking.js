const mongoose = require("mongoose");
const { VIVA, VIVA_BOOKING_STATUSES, VIVA_ATTENDANCE } = require("../constants");

const vivaBookingSchema = new mongoose.Schema(
  {
    slot: { type: mongoose.Schema.Types.ObjectId, ref: "VivaSlot", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    seatIndex: { type: Number, required: true, min: 0, max: VIVA.SEATS_PER_SLOT - 1 },
    // slot.startAt + seatIndex * SEAT_MINUTES, stored for sorting/display.
    startAt: { type: Date, required: true },
    // A cancelled booking is kept (not deleted) so the student can be shown
    // what happened to it; only active bookings hold a seat.
    status: {
      type: String,
      enum: Object.values(VIVA_BOOKING_STATUSES),
      default: VIVA_BOOKING_STATUSES.ACTIVE,
    },
    // Mongoose enum validation skips null, so null = not marked yet.
    attendance: { type: String, enum: Object.values(VIVA_ATTENDANCE), default: null },
    // Staff "Reopen Join" - lets a disconnected student rejoin after the
    // normal join window has closed.
    joinOverrideUntil: { type: Date, default: null },
    // Set when an admin moves the booking, so the student sees the change.
    rescheduledFrom: { type: Date, default: null },
    // Why a booking was cancelled when it wasn't a staff action, e.g.
    // "campus-changed" - shown to the student in their notice.
    cancelReason: { type: String, default: null },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    changedAt: { type: Date, default: null },
    noticeDismissedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const ACTIVE_ONLY = { partialFilterExpression: { status: VIVA_BOOKING_STATUSES.ACTIVE } };

// DB-level guarantees, race-safe without relying on app checks: one active
// booking per student, and one active student per seat.
vivaBookingSchema.index({ student: 1 }, { unique: true, ...ACTIVE_ONLY, name: "one_active_booking_per_student" });
vivaBookingSchema.index({ slot: 1, seatIndex: 1 }, { unique: true, ...ACTIVE_ONLY, name: "one_active_booking_per_seat" });
vivaBookingSchema.index({ student: 1, changedAt: -1 });

module.exports = mongoose.model("VivaBooking", vivaBookingSchema);
