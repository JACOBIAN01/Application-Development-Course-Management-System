const ROLES = Object.freeze({
  STUDENT: "student",
  TEACHER: "teacher",
  ADMIN: "admin",
});

const PROJECT_TYPES = Object.freeze({
  MAJOR_PROJECT: "Major Project",
  MINOR_PROJECT_1: "Terminal Application",
  MINOR_PROJECT_2: "Desktop Application",
  MINOR_PROJECT_3: "Mobile Application",
});

const PROJECT_STATUSES = Object.freeze({
  NOT_STARTED: "Not Started",
  PROBLEM_SELECTED: "Problem Selected",
  REPOSITORY_SUBMITTED: "Repository Submitted",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
});

const SYNC_FREQUENCIES = Object.freeze({
  ONCE_PER_WEEK: "once_per_week",
  TWICE_PER_WEEK: "twice_per_week",
  THREE_TIMES_PER_WEEK: "three_times_per_week",
});

// Whether a campus runs Major Project as a solo submission (today's
// behavior everywhere) or as a staff-formed team. Admin-configured per
// campus - see Settings.majorProjectTeamConfig.
const MAJOR_PROJECT_MODES = Object.freeze({
  INDIVIDUAL: "individual",
  GROUP: "group",
});

// A Team only ever exists for Major Project, and only ever already fully
// formed by staff via the Group Project MasterSheet (see
// teamRosterService.syncTeamsFromSheet) - there is no student-facing
// formation flow, so a team is "active" from the moment it's created.
// "dissolved" = an admin action (student removed/reset) ended a formerly
// active team.
// Minimum gap between two problem statement selections on the same project
// (unlimited changes, but not rapid churn - each change releases and claims
// a sheet row, and rows are exclusive per campus).
const PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const TEAM_STATUSES = Object.freeze({
  ACTIVE: "active",
  DISSOLVED: "dissolved",
});

// The 3 subjects that independently grade a Group-mode capstone (Major
// Project) team, each per-student rather than once per team - see
// CapstoneMark.
const MARK_SUBJECTS = Object.freeze({ ASD: "asd", ISD: "isd", DE: "de" });

// DE's rubric is conditional on a student's actual DB stack - one, two,
// or all three may apply, and CapstoneMark.deSubScores/deRubric are keyed
// by these same values - see capstoneMarkService.computeDeFinal.
const DE_STACKS = Object.freeze({ RDBMS: "rdbms", ORM: "orm", MONGODB: "mongodb" });

// Every viva-scheduling rule lives here so a change (e.g. 20-minute
// seats) is one edit. Times are IST: the course runs in India, and the
// server itself runs in UTC, so nothing may rely on the server's local day.
const VIVA = Object.freeze({
  DEFAULT_CAMPUS_NAME: "ADYPU",
  TIMEZONE: "Asia/Kolkata",
  IST_OFFSET: "+05:30",
  SEAT_MINUTES: 15,
  SEATS_PER_SLOT: 4, // 60 / SEAT_MINUTES
  FIRST_HOUR: 10, // first slot 10-11 AM
  LAST_HOUR: 20, // last slot 8-9 PM
  MAX_DAYS_AHEAD: 60,
  BOOKING_CUTOFF_MINUTES: 60,
  JOIN_EARLY_MINUTES: 2,
  JOIN_LATE_MINUTES: 2,
  REOPEN_JOIN_MINUTES: 10,
  MAX_MARKS: 10,
});

const VIVA_BOOKING_STATUSES = Object.freeze({ ACTIVE: "active", CANCELLED: "cancelled" });
const VIVA_ATTENDANCE = Object.freeze({ PRESENT: "present", ABSENT: "absent" });

module.exports = {
  VIVA,
  VIVA_BOOKING_STATUSES,
  VIVA_ATTENDANCE,
  ROLES,
  PROJECT_TYPES,
  PROJECT_STATUSES,
  SYNC_FREQUENCIES,
  MAJOR_PROJECT_MODES,
  TEAM_STATUSES,
  PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS,
  MARK_SUBJECTS,
  DE_STACKS,
};
