const { VIVA } = require("../constants");

const MINUTE_MS = 60 * 1000;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// "YYYY-MM-DD" of the given instant in IST. The server runs in UTC, so
// new Date().toDateString() is the wrong day between 00:00 and 05:30 IST.
function istDateString(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: VIVA.TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function isValidDateString(value) {
  if (typeof value !== "string" || !DATE_REGEX.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00${VIVA.IST_OFFSET}`);
  return !Number.isNaN(parsed.getTime()) && istDateString(parsed) === value;
}

// The instant an IST wall-clock hour starts on an IST date.
function istDateHourToDate(dateString, hour) {
  const hh = String(hour).padStart(2, "0");
  return new Date(`${dateString}T${hh}:00:00${VIVA.IST_OFFSET}`);
}

function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * MINUTE_MS);
}

module.exports = { istDateString, isValidDateString, istDateHourToDate, addMinutes };
