// 0-indexed column number -> spreadsheet column letter(s) ("A".."Z".."AA"...).
// Shared by teamRosterService's "Dash" tab and capstoneSheetService's
// ASD/ISD/DE tabs - both compute column positions from rubric lengths the
// same way.
function columnLetter(index) {
  let letter = "";
  let n = index;
  while (n >= 0) {
    letter = String.fromCharCode((n % 26) + 65) + letter;
    n = Math.floor(n / 26) - 1;
  }
  return letter;
}

module.exports = columnLetter;
