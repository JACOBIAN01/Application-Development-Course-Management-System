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
