import request from "./client";

export function getSettings() {
  return request("/settings");
}

export function updateSyncFrequency(syncFrequency) {
  return request("/settings", {
    method: "PUT",
    body: JSON.stringify({ syncFrequency }),
  });
}

export function syncNow() {
  return request("/settings/sync-now", { method: "POST" });
}

export function syncTeams() {
  return request("/settings/sync-teams", { method: "POST" });
}

export function getMajorProjectPendingGroups() {
  return request("/settings/major-project-pending-groups");
}

export function getMajorProjectRubric() {
  return request("/settings/major-project-rubric");
}

export function addMajorProjectRubricComponent({ label, maxMarks }) {
  return request("/settings/major-project-rubric", {
    method: "POST",
    body: JSON.stringify({ label, maxMarks }),
  });
}

export function removeMajorProjectRubricComponent(key) {
  return request(`/settings/major-project-rubric/${encodeURIComponent(key)}`, { method: "DELETE" });
}

export function getDeadlines({ studentId } = {}) {
  const query = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
  return request(`/settings/deadlines${query}`);
}

export function getCampusDeadlines() {
  return request("/settings/campus-deadlines");
}

export function updateCampusDeadlines(campusId, deadlines) {
  return request(`/settings/campus-deadlines/${campusId}`, {
    method: "PUT",
    body: JSON.stringify({ deadlines }),
  });
}

export function getMajorProjectConfig({ studentId } = {}) {
  const query = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
  return request(`/settings/major-project-config${query}`);
}

export function getMajorProjectConfigTable() {
  return request("/settings/major-project-config/table");
}

export function updateMajorProjectConfig(campusId, config) {
  return request(`/settings/major-project-config/${campusId}`, {
    method: "PUT",
    body: JSON.stringify(config),
  });
}
