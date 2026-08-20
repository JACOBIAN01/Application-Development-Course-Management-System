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

module.exports = { ROLES, PROJECT_TYPES, PROJECT_STATUSES, SYNC_FREQUENCIES };
