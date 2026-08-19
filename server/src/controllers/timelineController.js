const timelineService = require("../services/timelineService");

async function getProjectTimeline(req, res, next) {
  try {
    const weeks = await timelineService.getProjectTimeline(req.project._id);
    res.json({ weeks });
  } catch (error) {
    next(error);
  }
}

module.exports = { getProjectTimeline };
