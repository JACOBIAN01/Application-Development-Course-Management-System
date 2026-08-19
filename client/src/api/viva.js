import request from "./client";

export function getMyVivaMarks() {
  return request("/viva/me");
}
