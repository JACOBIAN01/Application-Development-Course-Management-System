import request from "./client";

export function getMyMarks() {
  return request("/marks/me");
}

export function getMyMajorProjectMarks() {
  return request("/marks/me/major-project");
}

export function getMyProjectBreakdowns() {
  return request("/marks/me/project-breakdowns");
}
