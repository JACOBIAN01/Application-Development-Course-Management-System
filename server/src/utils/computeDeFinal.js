// Shared by capstoneMarkService (in-app save) and capstoneSheetService
// (sheet pull) so DE's final is computed identically in both directions -
// pulled out to its own module (rather than living only in
// capstoneMarkService and being imported back by capstoneSheetService)
// because capstoneMarkService also calls into capstoneSheetService's
// mirror* functions, and a two-way require between those two service
// files would be a circular import.
function sumMap(map) {
  let total = 0;
  for (const value of (map || new Map()).values()) {
    if (typeof value === "number") total += value;
  }
  return total;
}

// Generic rule: DE final = average of the totals of whichever sub-rubrics
// are currently selected. Covers every combination (SQL-only, SQL+ORM,
// all three, Mongo-only) with one formula - no per-combination
// special-casing needed.
function computeDeFinal(deStacks, deSubScores) {
  if (!deStacks || deStacks.length === 0) return null;
  const totals = deStacks.map((stack) => sumMap(deSubScores?.[stack]));
  return totals.reduce((sum, t) => sum + t, 0) / totals.length;
}

module.exports = computeDeFinal;
