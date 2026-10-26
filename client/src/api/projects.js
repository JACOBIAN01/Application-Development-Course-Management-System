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

export function submitBuildLink(projectId, url) {
  return request(`/projects/${projectId}/build-link`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function submitSubmissionLink(projectId, url) {
  return request(`/projects/${projectId}/submission-link`, {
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

export function submitExecutable(projectId, file) {
  const formData = new FormData();
  formData.append("file", file);
  return request(`/projects/${projectId}/executable`, {
    method: "POST",
    body: formData,
  });
}

// Not routed through request() - the response is a binary file stream, not
// JSON. A plain anchor download authenticates via the existing session
// cookie on normal navigation.
export function getExecutableDownloadUrl(projectId) {
  const base = import.meta.env.VITE_API_URL || "/api";
  return `${base}/projects/${projectId}/executable`;
}
