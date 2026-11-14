const BASE_URL = import.meta.env.VITE_API_URL || "/api";

async function request(path, options = {}) {
  // A FormData body needs the browser to set its own multipart boundary -
  // forcing application/json here would corrupt it.
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${BASE_URL}${path}`, {
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.error || "Something went wrong. Please try again.");
    error.status = response.status;
    // False when the reply didn't come from our API at all (e.g. a proxy
    // timing out a long request) - lets callers show a better message.
    error.hasServerMessage = Boolean(data?.error);
    throw error;
  }

  return data;
}

export default request;
