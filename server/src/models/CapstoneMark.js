const mongoose = require("mongoose");
const { MARK_SUBJECTS, DE_STACKS } = require("../constants");

// One document per (team, student, subject) - the capstone (Major
// Project, Group mode) is graded per-student per-subject rather than
// once per team, unlike the flat Team.marks this is purely additive
// alongside. A dedicated collection (rather than nesting under Team) lets
// each of a team's up to 9 records be written atomically via
// findOneAndUpdate, so an ASD grader and a DE grader saving around the
// same time never clobber each other via a whole-document team.save().
const capstoneMarkSchema = new mongoose.Schema(
  {
    team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    subject: { type: String, enum: Object.values(MARK_SUBJECTS), required: true },

    // ASD/ISD only, keyed by that rubric's component `key`.
    components: { type: Map, of: { type: Number, default: null }, default: () => new Map() },
    // ASD/ISD: manually entered by the evaluator (matches Team.marks.final's
    // UX). DE: always server-computed (see capstoneMarkService.computeDeFinal)
    // - never accepted from the client, so it always stays consistent with
    // the visible per-stack sub-scores.
    final: { type: Number, default: null },

    // DE only: which sub-rubric(s) apply to this student's actual DB stack.
    deStacks: { type: [{ type: String, enum: Object.values(DE_STACKS) }], default: undefined },
    // DE only: per-selected-stack criterion scores.
    deSubScores: {
      rdbms: { type: Map, of: { type: Number, default: null }, default: () => new Map() },
      orm: { type: Map, of: { type: Number, default: null }, default: () => new Map() },
      mongodb: { type: Map, of: { type: Number, default: null }, default: () => new Map() },
    },

    // Free-text evaluator justification, all subjects. Optional - not
    // required to save marks. Editable alongside Final Marks in the
    // grading UI, synced to the sheet's last column.
    remarks: { type: String, default: null },
  },
  { timestamps: true }
);

capstoneMarkSchema.index({ team: 1, student: 1, subject: 1 }, { unique: true });
capstoneMarkSchema.index({ student: 1 }); // Marks Portal lookup

module.exports = mongoose.model("CapstoneMark", capstoneMarkSchema);
