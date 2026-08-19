import request from "./client";

export function listProjects() {
  return request("/projects");
}

export function submitRepository(projectId, url) {
  return request(`/projects/${projectId}/repository`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}
