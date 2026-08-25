const vivaService = require("../services/vivaService");
const campusService = require("../services/campusService");

async function getMyVivaMarks(req, res, next) {
  try {
    const campusName = await campusService.getCampusNameById(req.user.campus);
    const viva = await vivaService.getVivaMarks(req.user.urn, campusName);
    res.json({ viva });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMyVivaMarks };
