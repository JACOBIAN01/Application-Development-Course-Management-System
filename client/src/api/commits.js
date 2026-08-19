import request from "./client";

export function getCommitDetail(projectId, sha) {
  return request(`/projects/${projectId}/commits/${sha}`);
}
