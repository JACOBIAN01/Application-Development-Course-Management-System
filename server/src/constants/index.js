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

module.exports = {
  ROLES,
  PROJECT_TYPES,
  PROJECT_STATUSES,
  SYNC_FREQUENCIES,
  MAJOR_PROJECT_MODES,
  TEAM_STATUSES,
  MARK_SUBJECTS,
  DE_STACKS,
};
