const analyticsService = require("../services/analyticsService");

async function getWeeklyAnalytics(req, res, next) {
  try {
    const analytics = await analyticsService.getWeeklyAnalytics();
    res.json(analytics);
  } catch (error) {
    next(error);
  }
}

module.exports = { getWeeklyAnalytics };
