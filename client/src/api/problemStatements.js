import request from "./client";

export function listProblemStatements(type) {
  const query = type ? `?type=${encodeURIComponent(type)}` : "";
  return request(`/problem-statements${query}`);
}

export function selectProblemStatement(projectId, sheetId) {
  return request(`/projects/${projectId}/problem-statement`, {
    method: "POST",
    body: JSON.stringify({ sheetId }),
  });
}
