const marksPortalService = require("../services/marksPortalService");

async function getMyMarks(req, res, next) {
  try {
    const marks = await marksPortalService.getMarksForUrn(req.user.urn);
    res.json({ marks });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyMarks };
