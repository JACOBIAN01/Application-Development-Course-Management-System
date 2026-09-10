import request from "./client";

export function getMyTeam() {
  return request("/teams/mine");
}

export function getTeam(teamId) {
  return request(`/teams/${teamId}`);
}

export function submitTeamRepository(teamId, url) {
  return request(`/teams/${teamId}/repository`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function verifyTeamRepository(teamId, url) {
  return request(`/teams/${teamId}/repository/verify`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function updateMyGithubUsername(teamId, username) {
  return request(`/teams/${teamId}/members/me/github-username`, {
    method: "PUT",
    body: JSON.stringify({ username }),
  });
}

export function getTeamCommitBreakdown(teamId) {
  return request(`/teams/${teamId}/commit-breakdown`);
}

export function updateTeamMarks(teamId, { components, final }) {
  return request(`/teams/${teamId}/marks`, {
    method: "PUT",
    body: JSON.stringify({ components, final }),
  });
}
