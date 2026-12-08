import { auth } from "../config/firebase";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

// Calls our Express API.
// - Adds the logged-in user's Firebase token automatically
// - Returns only the "data" part of { success, message, data }
// - Throws an Error with the server's message if something goes wrong
export async function apiRequest(path, { method = "GET", body } = {}) {
  const headers = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const user = auth.currentUser;
  if (user) {
    // getIdToken() gives a fresh token (Firebase renews it when it expires)
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.success) {
    const error = new Error(
      result?.message || `Request failed (${response.status})`
    );
    error.status = response.status; // e.g. 401, 403, 404
    throw error;
  }

  return result.data;
}

// Short versions for the pages
export const api = {
  get: (path) => apiRequest(path),
  post: (path, body) => apiRequest(path, { method: "POST", body }),
  patch: (path, body) => apiRequest(path, { method: "PATCH", body }),
};