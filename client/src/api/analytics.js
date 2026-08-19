import request from "./client";

export function getWeeklyAnalytics() {
  return request("/analytics/weekly");
}
