const mongoose = require("mongoose");
const Team = require("../models/Team");
const AppError = require("../utils/AppError");
const { ROLES, TEAM_STATUSES } = require("../constants");

async function loadTeam(req, res, next) {
  try {
    const { teamId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(teamId)) {
      throw new AppError("Team not found.", 404);
    }

    const team = await Team.findById(teamId);
    if (!team) {
      throw new AppError("Team not found.", 404);
    }

    req.team = team;
    next();
  } catch (error) {
    next(error);
  }
}

function isActiveMember(team, userId) {
  const id = userId.toString();
  return team.status === TEAM_STATUSES.ACTIVE && team.members.some((entry) => (entry.student?._id || entry.student).toString() === id);
}

// A student may act on a team (submit its repository, verify a candidate
// URL, set their own GitHub username) only if they're an active member -
// teams are always already fully formed (staff-imported via the sheet),
// so there's no pending/invite-party case to account for. Must run after
// loadTeam.
function requireTeamAccess(req, res, next) {
  if (!isActiveMember(req.team, req.user._id)) {
    return next(new AppError("You do not have access to this team.", 403));
  }
  next();
}

// Read-only viewing (team details, commit breakdown): an active member,
// or a teacher/admin - same "owner or staff" split as
// projectAccess.requireProjectAccess, since ProjectDetailPage is viewable
// by staff for any student's project. Must run after loadTeam.
function requireTeamViewAccess(req, res, next) {
  const canView =
    isActiveMember(req.team, req.user._id) || req.user.role === ROLES.TEACHER || req.user.role === ROLES.ADMIN;

  if (!canView) {
    return next(new AppError("You do not have access to this team.", 403));
  }
  next();
}

module.exports = { loadTeam, requireTeamAccess, requireTeamViewAccess };
