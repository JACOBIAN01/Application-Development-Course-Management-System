import request from "./client";

export function listProblemStatements() {
  return request("/problem-statements");
}

export function selectProblemStatement(projectId, sheetId) {
  return request(`/projects/${projectId}/problem-statement`, {
    method: "POST",
    body: JSON.stringify({ sheetId }),
  });
}
