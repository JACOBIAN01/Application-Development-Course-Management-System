import request from "./client";

export function listStudents() {
  return request("/students");
}

export function getStudentProjects(studentId) {
  return request(`/students/${studentId}/projects`);
}

export function getStudentMarks(studentId) {
  return request(`/students/${studentId}/marks`);
}

export function clearProjectRepository(studentId, projectId) {
  return request(`/students/${studentId}/projects/${projectId}/clear-repository`, { method: "POST" });
}

export function resetProject(studentId, projectId) {
  return request(`/students/${studentId}/projects/${projectId}/reset`, { method: "POST" });
}

export function removeStudent(studentId) {
  return request(`/students/${studentId}`, { method: "DELETE" });
}

export function resetStudentPassword(studentId, newPassword) {
  return request(`/students/${studentId}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ newPassword: newPassword || undefined }),
  });
}
