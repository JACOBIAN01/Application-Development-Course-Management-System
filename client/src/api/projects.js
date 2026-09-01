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

export function submitAiChatHistoryLink(projectId, url) {
  return request(`/projects/${projectId}/ai-chat-history-link`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function verifyRepository(projectId, url) {
  return request(`/projects/${projectId}/repository/verify`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}
