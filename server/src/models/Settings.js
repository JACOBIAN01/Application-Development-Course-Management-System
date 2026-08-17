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
  },
  { timestamps: true }
);

module.exports = mongoose.model("Settings", settingsSchema);
