const analyticsService = require("../services/analyticsService");
const teamAnalyticsService = require("../services/teamAnalyticsService");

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

async function getTeamAnalytics(req, res, next) {
  try {
    const analytics = await teamAnalyticsService.getTeamAnalyticsOverview();
    res.json(analytics);
  } catch (error) {
    next(error);
  }
}

async function getMyActivity(req, res, next) {
  try {
    const activity = await analyticsService.getMyActivity(req.user._id);
    res.json(activity);
  } catch (error) {
    next(error);
  }
}

module.exports = { getWeeklyAnalytics, getProjectHealth, getTeamAnalytics, getMyActivity };
