// Owner: Dulni (Customer).
// All Firestore work for the Customer API: service locations and service requests.
// Field and status names follow the shared data contract (INTERIM_PLAN section 3).
import { FieldValue } from "firebase-admin/firestore";
import { db } from "../config/firebaseAdmin.js";

const LOCATIONS = "serviceLocations";
const REQUESTS = "serviceRequests";
const PHOTOS = "serviceRequestPhotos"; // photos are kept apart so request lists stay small
const PRIORITIES = ["low", "medium", "high"];
const OTHER = "other"; // "Other" choice for service category and pest type

// Who is at the premises (supervisor request). Only yes/no answers and an optional note,
// so we collect just what is needed to plan a safe treatment, no names or medical details.
// The Sub Admin's treatment plan compares these with each chemical's "extra care" list.
const HOUSEHOLD_KEYS = [
  "childrenPresent",
  "olderAdultsPresent",
  "pregnantPresent",
  "petsPresent",
  "foodAreasPresent",
  "breathingProblemsPresent",
];

// Shown when a customer tries to edit or cancel a request that is no longer "pending"
const LOCKED_MESSAGE =
  "This request has already been scheduled, so it can't be edited or cancelled. " +
  "If you urgently need to cancel it, please contact PCI Colombo directly.";

// ---------- Small helpers ----------

// Makes an error that app.js turns into { success: false, message, data: null }
// with the given HTTP status code (400 = bad input, 404 = not found).
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Turns a Firestore document into a plain object for the JSON reply.
// Firestore timestamps become ISO text, e.g. "2026-12-09T10:15:00.000Z".
function toJson(doc) {
  const data = doc.data();
  return {
    id: doc.id,
    ...data,
    createdAt: data.createdAt ? data.createdAt.toDate().toISOString() : null,
    updatedAt: data.updatedAt ? data.updatedAt.toDate().toISOString() : null,
  };
}

// Newest first. We sort in JavaScript (not with orderBy) so Firestore
// needs no extra index (INTERIM_PLAN section 3, "Query tip").
function newestFirst(a, b) {
  return (b.createdAt || "").localeCompare(a.createdAt || "");
}

// Checks that a value is non-empty text and returns it without extra spaces.
function requiredText(value, fieldName) {
  if (typeof value !== "string" || !value.trim()) {
    throw httpError(400, `${fieldName} is required`);
  }
  return value.trim();
}

// Reads one document and checks it belongs to this customer.
// Another customer's document gets the same "not found" reply,
// so nobody can find out which IDs exist.
async function getOwnDoc(collection, id, customerId, notFoundMessage) {
  const doc = await db.collection(collection).doc(id).get();
  if (!doc.exists || doc.data().customerId !== customerId) {
    throw httpError(404, notFoundMessage);
  }
  return doc;
}

// Optional map pin: both numbers in range, or both empty (null)
function checkMapPin(body) {
  const hasLatitude = body.latitude !== undefined && body.latitude !== null && body.latitude !== "";
  const hasLongitude = body.longitude !== undefined && body.longitude !== null && body.longitude !== "";
  if (!hasLatitude && !hasLongitude) {
    return { latitude: null, longitude: null };
  }
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  if (
    !hasLatitude || !hasLongitude ||
    !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180
  ) {
    throw httpError(400, "The map pin is not valid");
  }
  return { latitude, longitude };
}

// ---------- My profile (customers/{customerId}) ----------

const CUSTOMER_TYPES = ["individual", "organization"];
const CONTACT_METHODS = ["phone", "email", "whatsapp"];

// A phone number: digits with optional +, spaces or dashes, 7-15 digits in total
function checkPhone(value, fieldName, required) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) {
    if (required) throw httpError(400, `${fieldName} is required`);
    return "";
  }
  const digits = text.replace(/\D/g, "");
  if (!/^\+?[\d\s-]+$/.test(text) || digits.length < 7 || digits.length > 15) {
    throw httpError(400, `${fieldName} is not a valid phone number`);
  }
  return text;
}

// Optional text with a maximum length
function optionalText(value, fieldName, maxLength) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length > maxLength) throw httpError(400, `${fieldName} is too long`);
  return text;
}

// My profile, my email (from the login) and a small summary of my activity
export async function getProfile(customerId, email) {
  const doc = await db.collection("customers").doc(customerId).get();
  if (!doc.exists) {
    throw httpError(404, "Customer profile not found");
  }

  const [locations, requests] = await Promise.all([
    db.collection(LOCATIONS).where("customerId", "==", customerId).get(),
    db.collection(REQUESTS).where("customerId", "==", customerId).get(),
  ]);
  const statuses = requests.docs.map((request) => request.data().status);
  const count = (list) => statuses.filter((status) => list.includes(status)).length;

  return {
    ...toJson(doc),
    email,
    stats: {
      activeLocations: locations.docs.filter((location) => location.data().status === "active").length,
      totalRequests: statuses.length,
      activeRequests: count(["pending", "inspection_scheduled", "in_progress"]),
      completedRequests: count(["inspection_completed", "completed"]),
    },
  };
}

// Update my profile. userUid and status can never be changed here.
export async function updateProfile(customerId, email, body = {}) {
  const doc = await db.collection("customers").doc(customerId).get();
  if (!doc.exists) {
    throw httpError(404, "Customer profile not found");
  }

  const customerType = body.customerType || "individual";
  if (!CUSTOMER_TYPES.includes(customerType)) {
    throw httpError(400, "Customer type must be individual or organization");
  }
  const preferredContactMethod = body.preferredContactMethod || "phone";
  if (!CONTACT_METHODS.includes(preferredContactMethod)) {
    throw httpError(400, "Preferred contact method must be phone, email or WhatsApp");
  }

  const displayName = requiredText(body.displayName, "Full name");
  if (displayName.length > 80) throw httpError(400, "Full name is too long");

  const changes = {
    displayName,
    customerType,
    // An organization needs its name; an individual has none
    organizationName:
      customerType === "organization"
        ? requiredText(body.organizationName, "Organization name")
        : "",
    contactPerson: optionalText(body.contactPerson, "Contact person", 80),
    contactNumber: checkPhone(body.contactNumber, "Contact number", true),
    alternateNumber: checkPhone(body.alternateNumber, "Alternate number", false),
    preferredContactMethod,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (changes.organizationName.length > 120) throw httpError(400, "Organization name is too long");

  await doc.ref.update(changes);
  return getProfile(customerId, email);
}

// ---------- Service locations ----------

export async function listLocations(customerId) {
  const snapshot = await db
    .collection(LOCATIONS)
    .where("customerId", "==", customerId)
    .get();

  return snapshot.docs.map(toJson).sort(newestFirst);
}

export async function createLocation(customerId, body = {}) {
  const location = {
    customerId, // always from the login, never from the browser
    name: requiredText(body.name, "Location name"),
    addressLine1: requiredText(body.addressLine1, "Address"),
    city: requiredText(body.city, "City"),
    contactPerson: requiredText(body.contactPerson, "Contact person"),
    contactNumber: requiredText(body.contactNumber, "Contact number"),
    notes: typeof body.notes === "string" ? body.notes.trim() : "",
    ...checkMapPin(body),
    status: "active",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  const ref = await db.collection(LOCATIONS).add(location);
  return toJson(await ref.get()); // read it back to get the real timestamps
}

export async function updateLocation(customerId, locationId, body = {}) {
  const doc = await getOwnDoc(LOCATIONS, locationId, customerId, "Location not found");

  if (doc.data().status === "archived") {
    throw httpError(400, "Archived locations cannot be edited");
  }

  // Only these fields can be changed. customerId and status are never taken from the body.
  const changes = {
    name: requiredText(body.name, "Location name"),
    addressLine1: requiredText(body.addressLine1, "Address"),
    city: requiredText(body.city, "City"),
    contactPerson: requiredText(body.contactPerson, "Contact person"),
    contactNumber: requiredText(body.contactNumber, "Contact number"),
    notes: typeof body.notes === "string" ? body.notes.trim() : "",
    ...checkMapPin(body),
    updatedAt: FieldValue.serverTimestamp(),
  };

  await doc.ref.update(changes);
  return toJson(await doc.ref.get());
}

// We never delete records; archiving hides the location instead.
export async function archiveLocation(customerId, locationId) {
  const doc = await getOwnDoc(LOCATIONS, locationId, customerId, "Location not found");

  await doc.ref.update({
    status: "archived",
    updatedAt: FieldValue.serverTimestamp(),
  });
  return toJson(await doc.ref.get());
}

// Restore an archived location, so it can be used for requests again
export async function unarchiveLocation(customerId, locationId) {
  const doc = await getOwnDoc(LOCATIONS, locationId, customerId, "Location not found");

  if (doc.data().status !== "archived") {
    throw httpError(400, "This location is not archived");
  }

  await doc.ref.update({
    status: "active",
    updatedAt: FieldValue.serverTimestamp(),
  });
  return toJson(await doc.ref.get());
}

// ---------- Service requests ----------

export async function listRequests(customerId) {
  const snapshot = await db
    .collection(REQUESTS)
    .where("customerId", "==", customerId)
    .get();

  return snapshot.docs.map(toJson).sort(newestFirst);
}

export async function getRequest(customerId, requestId) {
  const doc = await getOwnDoc(REQUESTS, requestId, customerId, "Service request not found");
  return toJson(doc);
}

// Checks the request form fields (used for both "submit" and "edit")
// and returns only the fields we save. Throws a 400 error if something is wrong.
async function checkRequestFields(customerId, body) {
  const locationId = requiredText(body.locationId, "Service location");
  const serviceCategoryId = requiredText(body.serviceCategoryId, "Service category");
  const description = requiredText(body.description, "Description");
  const priority = body.priority || "medium";
  const pestCategoryIds = body.pestCategoryIds;

  if (!PRIORITIES.includes(priority)) {
    throw httpError(400, "Priority must be low, medium or high");
  }

  // One pest per request: each pest needs a different chemical treatment.
  // (Still an array, as in the data contract, but with exactly one ID.)
  if (!Array.isArray(pestCategoryIds) || pestCategoryIds.length === 0) {
    throw httpError(400, "Select a pest type");
  }
  if (pestCategoryIds.length > 1) {
    throw httpError(400, "Choose only one pest type per request. Send a separate request for another pest.");
  }

  // The location must be this customer's own, active location.
  const location = await db.collection(LOCATIONS).doc(locationId).get();
  if (
    !location.exists ||
    location.data().customerId !== customerId ||
    location.data().status !== "active"
  ) {
    throw httpError(400, "Choose one of your active service locations");
  }

  // Service category: "other" needs a typed name, anything else must exist and be active.
  let otherServiceCategory = "";
  if (serviceCategoryId === OTHER) {
    otherServiceCategory = requiredText(body.otherServiceCategory, "Other service category");
  } else {
    const category = await db.collection("serviceCategories").doc(serviceCategoryId).get();
    if (!category.exists || category.data().status !== "active") {
      throw httpError(400, "Unknown service category");
    }
  }

  // Pest types: "other" needs a typed name, every other id must exist and be active.
  let otherPestType = "";
  for (const pestId of pestCategoryIds) {
    if (pestId === OTHER) {
      otherPestType = requiredText(body.otherPestType, "Other pest type");
      continue;
    }
    const pest =
      typeof pestId === "string" && pestId
        ? await db.collection("pestCategories").doc(pestId).get()
        : null;
    if (!pest || !pest.exists || pest.data().status !== "active") {
      throw httpError(400, `Unknown pest type: ${pestId}`);
    }
  }

  const householdSafety = checkHousehold(body.householdSafety);

  // Optional floor number, e.g. "Ground" or "3"
  const floorNumber = typeof body.floorNumber === "string" ? body.floorNumber.trim() : "";
  if (floorNumber.length > 20) {
    throw httpError(400, "Floor number is too long");
  }

  return {
    locationId,
    floorNumber,
    ...checkPreferredSlot(body),
    serviceCategoryId,
    otherServiceCategory,
    pestCategoryIds: [...new Set(pestCategoryIds)], // remove duplicates
    otherPestType,
    description,
    priority,
    householdSafety,
  };
}

// Checks the "Who is at the premises?" answers: every answer is true or false (missing = false)
function checkHousehold(value) {
  if (value === undefined || value === null) value = {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw httpError(400, "Household details are not valid");
  }
  const answers = {};
  for (const key of HOUSEHOLD_KEYS) {
    const answer = value[key] ?? false;
    if (typeof answer !== "boolean") throw httpError(400, "Household answers must be yes or no");
    answers[key] = answer;
  }
  const otherConcerns = typeof value.otherConcerns === "string" ? value.otherConcerns.trim() : "";
  if (otherConcerns.length > 300) {
    throw httpError(400, "Other concerns must be 300 characters or less");
  }
  answers.otherConcerns = otherConcerns;
  return answers;
}

// Today's date in Sri Lanka as "YYYY-MM-DD" (en-CA formats dates that way)
function todayInColombo() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
}

// Checks a "YYYY-MM-DD" date (e.g. "2026-12-16") and returns it
function requiredDate(value, fieldName) {
  const text = requiredText(value, fieldName);
  const date = new Date(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== text) {
    throw httpError(400, `${fieldName} must be a valid date`);
  }
  return text;
}

// Checks a 24-hour "HH:MM" time (e.g. "13:00") and returns it
function requiredTime(value, fieldName) {
  const text = requiredText(value, fieldName);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) {
    throw httpError(400, `${fieldName} must be a valid time`);
  }
  return text;
}

// Preferred service dates and time period, e.g. 16-20 Dec, 13:00-16:30.
// Dates are compared as text: "YYYY-MM-DD" sorts in date order.
function checkPreferredSlot(body) {
  const preferredStartDate = requiredDate(body.preferredStartDate, "Preferred start date");
  const preferredEndDate = requiredDate(body.preferredEndDate, "Preferred end date");
  const preferredTimeFrom = requiredTime(body.preferredTimeFrom, "Preferred time from");
  const preferredTimeTo = requiredTime(body.preferredTimeTo, "Preferred time to");

  if (preferredStartDate < todayInColombo()) {
    throw httpError(400, "Preferred dates can't be in the past");
  }
  if (preferredEndDate < preferredStartDate) {
    throw httpError(400, "Preferred end date must be on or after the start date");
  }
  if (preferredTimeTo <= preferredTimeFrom) {
    throw httpError(400, "Preferred time 'to' must be later than 'from'");
  }
  return { preferredStartDate, preferredEndDate, preferredTimeFrom, preferredTimeTo };
}

// Only "pending" requests can be edited or cancelled by the customer.
function checkStillPending(request) {
  if (request.status === "cancelled") {
    throw httpError(400, "This request has already been cancelled");
  }
  if (request.status !== "pending") {
    throw httpError(400, LOCKED_MESSAGE);
  }
}

export async function createRequest(customerId, body = {}) {
  const fields = await checkRequestFields(customerId, body);

  const request = {
    customerId, // always from the login, never from the browser
    ...fields,
    status: "pending", // the Sub Admin moves it on from here
    inspectionId: null, // set by the Sub Admin when an inspection is scheduled
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  const ref = await db.collection(REQUESTS).add(request);
  return toJson(await ref.get());
}

// Edit my request (only while it is still "pending")
export async function updateRequest(customerId, requestId, body = {}) {
  // First check: gives the clear "locked" message before we look at the form fields
  const doc = await getOwnDoc(REQUESTS, requestId, customerId, "Service request not found");
  checkStillPending(doc.data());
  const fields = await checkRequestFields(customerId, body);

  // Check again and save in ONE transaction: if the Sub Admin schedules an inspection
  // at the same moment, Firestore runs this again with the new status and we refuse.
  await db.runTransaction(async (transaction) => {
    const latest = await transaction.get(doc.ref);
    if (!latest.exists || latest.data().customerId !== customerId) {
      throw httpError(404, "Service request not found");
    }
    checkStillPending(latest.data());
    transaction.update(doc.ref, { ...fields, updatedAt: FieldValue.serverTimestamp() });
  });
  return toJson(await doc.ref.get());
}

// A customer can only cancel a request that is still "pending".
// Read, check and save happen in ONE transaction, so a cancel can never slip in at the
// same moment the Sub Admin schedules an inspection (Firestore retries with the new status).
export async function cancelRequest(customerId, requestId) {
  if (typeof requestId !== "string" || !requestId || requestId.includes("/")) {
    throw httpError(404, "Service request not found");
  }
  const ref = db.collection(REQUESTS).doc(requestId);

  await db.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref);
    if (!doc.exists || doc.data().customerId !== customerId) {
      throw httpError(404, "Service request not found");
    }
    checkStillPending(doc.data());
    transaction.update(ref, {
      status: "cancelled",
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return toJson(await ref.get());
}

// ---------- Photos of the pest problem (optional, up to 3 per request) ----------
// Stored in Firestore as base64 text (Firebase Storage needs the paid plan).
// The browser shrinks each photo first; a Firestore document holds at most 1 MB.

const MAX_PHOTOS = 3;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

// The photo's details without the (big) image data
function photoInfo(doc) {
  const data = doc.data();
  return {
    id: doc.id,
    requestId: data.requestId,
    contentType: data.contentType,
    sizeBytes: data.sizeBytes,
    createdAt: data.createdAt ? data.createdAt.toDate().toISOString() : null,
  };
}

// Add one photo to my request (only while it is still "pending")
export async function addRequestPhoto(customerId, requestId, contentType, imageData) {
  const request = await getOwnDoc(REQUESTS, requestId, customerId, "Service request not found");
  checkStillPending(request.data());

  const type = (contentType || "").split(";")[0].trim().toLowerCase();
  if (!PHOTO_TYPES.includes(type) || !Buffer.isBuffer(imageData) || imageData.length === 0) {
    throw httpError(400, "Please send a JPEG, PNG or WebP photo");
  }

  const existing = await db.collection(PHOTOS).where("requestId", "==", requestId).get();
  if (existing.size >= MAX_PHOTOS) {
    throw httpError(400, `You can add up to ${MAX_PHOTOS} photos to a request`);
  }

  const ref = await db.collection(PHOTOS).add({
    requestId,
    customerId,
    contentType: type,
    sizeBytes: imageData.length,
    data: imageData.toString("base64"),
    createdAt: FieldValue.serverTimestamp(),
  });

  // Keep a count on the request, so lists can show "2 photos" without loading them
  await request.ref.update({ photoCount: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() });
  return photoInfo(await ref.get());
}

// List the photos of my request (details only, oldest first)
export async function listRequestPhotos(customerId, requestId) {
  await getOwnDoc(REQUESTS, requestId, customerId, "Service request not found");
  const snapshot = await db
    .collection(PHOTOS)
    .where("requestId", "==", requestId)
    .select("requestId", "contentType", "sizeBytes", "createdAt") // skip the image data
    .get();
  return snapshot.docs.map(photoInfo).sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
}

// One photo of my request, checked to belong to it
async function getOwnPhotoDoc(customerId, requestId, photoId) {
  await getOwnDoc(REQUESTS, requestId, customerId, "Service request not found");
  const photo = await db.collection(PHOTOS).doc(photoId).get();
  if (!photo.exists || photo.data().requestId !== requestId || photo.data().customerId !== customerId) {
    throw httpError(404, "Photo not found");
  }
  return photo;
}

// The image itself, to send back as a picture
export async function getRequestPhoto(customerId, requestId, photoId) {
  const photo = await getOwnPhotoDoc(customerId, requestId, photoId);
  return {
    contentType: photo.data().contentType,
    image: Buffer.from(photo.data().data, "base64"),
  };
}

// Remove a photo (only while the request is still "pending")
export async function deleteRequestPhoto(customerId, requestId, photoId) {
  const photo = await getOwnPhotoDoc(customerId, requestId, photoId);
  const request = await db.collection(REQUESTS).doc(requestId).get();
  checkStillPending(request.data());

  // A photo is not a business record, so it is really deleted (not archived)
  await photo.ref.delete();
  await request.ref.update({ photoCount: FieldValue.increment(-1), updatedAt: FieldValue.serverTimestamp() });
  return { id: photoId };
}


// ---------- Treatment plans and my permission (supervisor request) ----------
// The Sub Admin sends a plan after the inspection (treatmentProposals/{inspectionId}).
// I read the chemicals, side effects and precautions, then agree or decline.
// Every answer is also kept as a record in treatmentConsents (who, when, which version).

const PLANS = "treatmentProposals";
const CONSENTS = "treatmentConsents";

// Plan -> JSON, with all timestamps as ISO text
function planJson(doc) {
  const data = doc.data();
  const iso = (value) => (value && value.toDate ? value.toDate().toISOString() : value ?? null);
  return { id: doc.id, ...data, createdAt: iso(data.createdAt), updatedAt: iso(data.updatedAt),
    decidedAt: iso(data.decidedAt), treatmentCompletedAt: iso(data.treatmentCompletedAt) };
}

// All plans for my requests, newest first, with the location name
export async function listTreatmentPlans(customerId) {
  const [plans, locations] = await Promise.all([
    db.collection(PLANS).where("customerId", "==", customerId).get(),
    db.collection(LOCATIONS).where("customerId", "==", customerId).get(),
  ]);
  const locationNames = Object.fromEntries(locations.docs.map((doc) => [doc.id, doc.data().name]));

  return plans.docs
    .map((doc) => ({ ...planJson(doc), locationName: locationNames[doc.data().locationId] || "-" }))
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

// Agree or decline one plan.
// Body: { decision: "accepted" | "declined", version: 2, acknowledged: true }
// "version" makes sure I answer the plan I actually read: if the Sub Admin changed it
// in the meantime, the answer is refused and I must read the new version.
export async function decideTreatmentPlan(customerId, planId, body = {}, uid) {
  const { decision, version, acknowledged } = body;
  if (decision !== "accepted" && decision !== "declined") {
    throw httpError(400, 'Decision must be "accepted" or "declined"');
  }
  if (decision === "accepted" && acknowledged !== true) {
    throw httpError(400, "Please confirm that you have read the side effects and precautions");
  }
  if (!Number.isInteger(version)) {
    throw httpError(400, "Plan version is required");
  }
  if (typeof planId !== "string" || !planId || planId.includes("/")) {
    throw httpError(404, "Treatment plan not found");
  }

  const planRef = db.collection(PLANS).doc(planId);
  const consentRef = db.collection(CONSENTS).doc(); // new record

  await db.runTransaction(async (transaction) => {
    const planDoc = await transaction.get(planRef);
    if (!planDoc.exists || planDoc.data().customerId !== customerId) {
      throw httpError(404, "Treatment plan not found");
    }
    const plan = planDoc.data();
    if (plan.version !== version) {
      throw httpError(409, "This plan has been changed. Please read the new version and answer again.");
    }
    if (plan.status !== "awaiting_consent") {
      throw httpError(409, "You have already answered this plan");
    }

    transaction.set(consentRef, {
      proposalId: planId,
      proposalVersion: plan.version,
      inspectionId: plan.inspectionId,
      customerId,
      decision,
      acknowledgedPrecautions: decision === "accepted",
      decidedByUid: uid,
      decidedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    });
    transaction.update(planRef, {
      status: decision,
      decidedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return planJson(await planRef.get());
}
