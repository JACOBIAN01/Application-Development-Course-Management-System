// Blank-tolerant cell parse: a blank/missing sheet cell means "no value
// entered yet" (null), never 0 or NaN - distinct from parseMarkValue.js,
// which validates and clamps a value a user is actively submitting.
function parseMarkCell(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

module.exports = parseMarkCell;
