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

export function getDeadlines({ studentId } = {}) {
  const query = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
  return request(`/settings/deadlines${query}`);
}

export function updateDeadlines(deadlines) {
  return request("/settings", {
    method: "PUT",
    body: JSON.stringify({ deadlines }),
  });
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
