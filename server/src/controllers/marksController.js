const marksPortalService = require("../services/marksPortalService");
const campusService = require("../services/campusService");
const capstoneMarkService = require("../services/capstoneMarkService");
const Project = require("../models/Project");
const Team = require("../models/Team");
const { PROJECT_TYPES, TEAM_STATUSES, MARK_SUBJECTS } = require("../constants");

async function getMyMarks(req, res, next) {
  try {
    const campusName = await campusService.getCampusNameById(req.user.campus);
    const marks = await marksPortalService.getMarksForUrn(req.user.urn, campusName);

    // A teamed Major Project's mark is the team's Final Marks (rubric-based,
    // entered in-app - see teamService.updateTeamMarks), not the individual
    // Marks Portal sheet's column - that column is never written for a
    // teamed student in the first place.
    const majorProject = await Project.findOne({ student: req.user._id, type: PROJECT_TYPES.MAJOR_PROJECT });
    const isCapstoneTeamed = Boolean(majorProject?.team);
    if (isCapstoneTeamed) {
      const team = await Team.findById(majorProject.team).select("marks status");
      if (team && team.status === TEAM_STATUSES.ACTIVE) {
        marks.majorProject = team.marks?.final ?? null;
      }
    }

    // Additive: this student's own capstone (ASD/ISD/DE) subject scores.
    // `isCapstoneTeamed` tells the frontend whether to show the 3-subject
    // breakdown instead of the legacy single "Major Project" row - a
    // student not on a Group-mode team never gets ASD/ISD/DE records at
    // all, so null-checking the scores themselves isn't reliable (they're
    // legitimately null before grading starts even for a teamed student).
    marks.isCapstoneTeamed = isCapstoneTeamed;
    if (isCapstoneTeamed) {
      const capstoneMarks = await capstoneMarkService.getStudentCapstoneMarks(req.user._id);
      const bySubject = new Map(capstoneMarks.map((m) => [m.subject, m.final ?? null]));
      marks.asd = bySubject.get(MARK_SUBJECTS.ASD) ?? null;
      marks.isd = bySubject.get(MARK_SUBJECTS.ISD) ?? null;
      marks.de = bySubject.get(MARK_SUBJECTS.DE) ?? null;
    }

    res.json({ marks });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyMarks };
