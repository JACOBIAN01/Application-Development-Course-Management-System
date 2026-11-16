// Viva times are always shown in IST, whatever the viewer's computer is
// set to - the course and every viva run on India time.
const TIMEZONE = "Asia/Kolkata";

const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, weekday: "short", day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat("en-IN", { timeZone: TIMEZONE, hour: "numeric", minute: "2-digit", hour12: true });
const keyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });

export const VIVA_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

export function formatVivaDate(value) {
  return dateFormat.format(new Date(value));
}

export function formatVivaTime(value) {
  return timeFormat.format(new Date(value)).toUpperCase();
}

export function formatVivaRange(start, end) {
  return `${formatVivaTime(start)} – ${formatVivaTime(end)} IST`;
}

export function formatHourLabel(hour) {
  const toLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;
  return `${toLabel(hour)} – ${toLabel(hour + 1)}`;
}

// "YYYY-MM-DD" in IST, for grouping by day.
export function vivaDateKey(value) {
  return keyFormat.format(new Date(value));
}

export function todayDateKey(now = new Date()) {
  return keyFormat.format(now);
}

export function formatCountdown(ms) {
  if (ms <= 0) return "now";
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  const seconds = Math.floor((ms % 60000) / 1000);
  return `in ${minutes}:${String(seconds).padStart(2, "0")}`;
}

function toCalendarStamp(value) {
  return new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

// Google Calendar "template" link - no API, no Meet link inside (the link
// is only given out during the join window).
export function googleCalendarUrl({ startAt, endAt, instructorName }) {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: "Application Development Viva",
    dates: `${toCalendarStamp(startAt)}/${toCalendarStamp(endAt)}`,
    details: `Viva with ${instructorName || "your instructor"}. Join from the ADCMS portal - the Join button turns on 2 minutes before your time.`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
