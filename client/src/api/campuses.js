import request from "./client";

export function listCampuses() {
  return request("/campuses");
}

export function createCampus(name, emailDomain) {
  return request("/campuses", {
    method: "POST",
    body: JSON.stringify({ name, emailDomain }),
  });
}

export function updateCampus(campusId, name, emailDomain) {
  return request(`/campuses/${campusId}`, {
    method: "PUT",
    body: JSON.stringify({ name, emailDomain }),
  });
}

export function deactivateCampus(campusId) {
  return request(`/campuses/${campusId}/deactivate`, { method: "POST" });
}

export function activateCampus(campusId) {
  return request(`/campuses/${campusId}/activate`, { method: "POST" });
}
