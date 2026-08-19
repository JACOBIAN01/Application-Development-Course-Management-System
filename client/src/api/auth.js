import request from "./client";

export function login(email, password) {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function register(name, email, password, urn) {
  return request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password, urn }),
  });
}

export function logout() {
  return request("/auth/logout", { method: "POST" });
}

export function resetPassword(email, newPassword) {
  return request("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, newPassword }),
  });
}

export function getMe() {
  return request("/auth/me");
}
