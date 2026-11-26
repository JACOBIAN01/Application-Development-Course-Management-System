import request from "./client";

export function getMyMarks() {
  return request("/marks/me");
}

export function getMyMajorProjectMarks() {
  return request("/marks/me/major-project");
}
