import request from "./client";

export function listProjects() {
  return request("/projects");
}
