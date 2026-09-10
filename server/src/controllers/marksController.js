const marksPortalService = require("../services/marksPortalService");
const campusService = require("../services/campusService");
const Project = require("../models/Project");
const Team = require("../models/Team");
const { PROJECT_TYPES, TEAM_STATUSES } = require("../constants");

async function getMyMarks(req, res, next) {
  try {
    const campusName = await campusService.getCampusNameById(req.user.campus);
    const marks = await marksPortalService.getMarksForUrn(req.user.urn, campusName);

    // A teamed Major Project's mark is the team's Final Marks (rubric-based,
    // entered in-app - see teamService.updateTeamMarks), not the individual
    // Marks Portal sheet's column - that column is never written for a
    // teamed student in the first place.
    const majorProject = await Project.findOne({ student: req.user._id, type: PROJECT_TYPES.MAJOR_PROJECT });
    if (majorProject?.team) {
      const team = await Team.findById(majorProject.team).select("marks status");
      if (team && team.status === TEAM_STATUSES.ACTIVE) {
        marks.majorProject = team.marks?.final ?? null;
      }
    }

    res.json({ marks });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyMarks };
