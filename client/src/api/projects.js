import request from "./client";

export function listProjects() {
  return request("/projects");
}

export function getProject(projectId) {
  return request(`/projects/${projectId}`);
}

export function getProjectTimeline(projectId) {
  return request(`/projects/${projectId}/timeline`);
}

export function submitRepository(projectId, url) {
  return request(`/projects/${projectId}/repository`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}
