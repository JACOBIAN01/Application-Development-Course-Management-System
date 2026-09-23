import request from "./client";

export function listUsers() {
  return request("/users");
}

export function resetUserPassword(userId, newPassword) {
  return request(`/users/${userId}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ newPassword: newPassword || undefined }),
  });
}

export function removeUser(userId) {
  return request(`/users/${userId}`, { method: "DELETE" });
}
