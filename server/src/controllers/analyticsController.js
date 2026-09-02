const analyticsService = require("../services/analyticsService");

async function getWeeklyAnalytics(req, res, next) {
  try {
    const analytics = await analyticsService.getWeeklyAnalytics();
    res.json(analytics);
  } catch (error) {
    next(error);
  }
}

async function getProjectHealth(req, res, next) {
  try {
    const health = await analyticsService.getProjectHealth();
    res.json(health);
  } catch (error) {
    next(error);
  }
}

module.exports = { getWeeklyAnalytics, getProjectHealth };
