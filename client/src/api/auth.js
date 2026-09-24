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

export function googleSignIn(credential) {
  return request("/auth/google", {
    method: "POST",
    body: JSON.stringify({ credential }),
  });
}

export function logout() {
  return request("/auth/logout", { method: "POST" });
}

export function getMe() {
  return request("/auth/me");
}

export function updateEmail(email) {
  return request("/auth/email", {
    method: "PUT",
    body: JSON.stringify({ email }),
  });
}

export function updateUrn(urn) {
  return request("/auth/urn", {
    method: "PUT",
    body: JSON.stringify({ urn }),
  });
}
