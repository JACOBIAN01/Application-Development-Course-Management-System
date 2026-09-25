const AppError = require("./AppError");

// Shared mark-entry validation: clamp-rejecting (not clamping) a raw
// evaluator-entered value to [0, maxMarks]. Used by teamService's flat
// Major Project rubric marks and by capstoneMarkService's ASD/ISD/DE
// marks - same rule, one implementation.
function parseMarkValue(value, { maxMarks, label }) {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new AppError(`${label} must be a non-negative number.`, 400);
  }
  if (maxMarks !== null && maxMarks !== undefined && parsed > maxMarks) {
    throw new AppError(`${label} cannot exceed ${maxMarks}.`, 400);
  }
  return parsed;
}

module.exports = parseMarkValue;
