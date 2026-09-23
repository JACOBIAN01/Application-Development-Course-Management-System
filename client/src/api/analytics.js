import request from "./client";

export function getWeeklyAnalytics() {
  return request("/analytics/weekly");
}

export function getProjectHealth() {
  return request("/analytics/project-health");
}

export function getTeamAnalytics() {
  return request("/analytics/teams");
}

export function getMyActivity() {
  return request("/analytics/me");
}
