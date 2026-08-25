const marksPortalService = require("../services/marksPortalService");
const campusService = require("../services/campusService");

async function getMyMarks(req, res, next) {
  try {
    const campusName = await campusService.getCampusNameById(req.user.campus);
    const marks = await marksPortalService.getMarksForUrn(req.user.urn, campusName);
    res.json({ marks });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyMarks };
