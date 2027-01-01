// Owner: Dulni (Customer). Photos of the pest problem: shrink, upload, view, delete.
// Photos are sent as the image itself (not JSON), so this file calls fetch directly
// and adds the login token the same way services/api.js does.
import { auth } from "../../config/firebase";
import { api, apiRequest } from "../../services/api";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
export const MAX_PHOTOS = 3;

// "Authorization: Bearer <token>" for the logged-in user
async function authHeaders() {
  const user = auth.currentUser;
  return user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {};
}

// Makes a phone photo smaller before upload: longest side 1280 px, JPEG.
// A 4 MB phone photo usually becomes about 150-300 KB (the server limit is 700 KB).
export async function shrinkPhoto(file, maxSide = 1280) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`"${file.name}" can't be read. Please choose a JPG or PNG photo.`);
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const toJpeg = (quality) => new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  let blob = await toJpeg(0.75);
  if (blob && blob.size > 650 * 1024) {
    blob = await toJpeg(0.55); // still too big: lower the quality once
  }
  if (!blob) {
    throw new Error(`"${file.name}" can't be read. Please choose a JPG or PNG photo.`);
  }
  return blob;
}

// POST the photo to my request. Returns the photo's details.
export async function uploadPhoto(requestId, blob) {
  let response;
  try {
    response = await fetch(`${API_URL}/api/customers/service-requests/${requestId}/photos`, {
      method: "POST",
      headers: { "Content-Type": blob.type || "image/jpeg", ...(await authHeaders()) },
      body: blob,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Photo upload failed (${response.status})`);
  }
  return result.data;
}

// The list of my request's photos (details only)
export function listPhotos(requestId) {
  return api.get(`/api/customers/service-requests/${requestId}/photos`);
}

// Loads one photo and returns a temporary address for <img src="...">.
// Call URL.revokeObjectURL(address) when it is no longer shown.
export async function loadPhotoUrl(requestId, photoId) {
  const response = await fetch(
    `${API_URL}/api/customers/service-requests/${requestId}/photos/${photoId}`,
    { headers: await authHeaders() }
  );
  if (!response.ok) {
    throw new Error("A photo couldn't be loaded.");
  }
  return URL.createObjectURL(await response.blob());
}

// Remove one photo (only while the request is "pending")
export function deletePhoto(requestId, photoId) {
  return apiRequest(`/api/customers/service-requests/${requestId}/photos/${photoId}`, { method: "DELETE" });
}
