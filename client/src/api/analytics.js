import request from "./client";

export function getWeeklyAnalytics() {
  return request("/analytics/weekly");
}

export function getProjectHealth() {
  return request("/analytics/project-health");
}
