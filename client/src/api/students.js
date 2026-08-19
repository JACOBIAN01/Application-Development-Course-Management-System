import request from "./client";

export function listStudents() {
  return request("/students");
}

export function getStudentProjects(studentId) {
  return request(`/students/${studentId}/projects`);
}
