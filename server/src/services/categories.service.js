// Owner: Yasasmi (Main Admin).
// CRUD for the two category lists (INTERIM_PLAN §3):
//   pestCategories/{id}:    name, status
//   serviceCategories/{id}: name, description, status
// Records are never deleted: "archive" sets status to "archived".
import { FieldValue } from "firebase-admin/firestore";

// An error that carries the HTTP status code the route should send.
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// "Bed Bugs" -> "bed_bugs" (same style as the fixed IDs, e.g. pest_control)
function makeId(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function checkName(name) {
  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60) {
    throw httpError(400, "Name must be 2 to 60 characters");
  }
  return name.trim().replace(/\s+/g, " "); // "Bed  Bugs" -> "Bed Bugs"
}

function checkDescription(description) {
  if (typeof description !== "string" || description.trim().length > 300) {
    throw httpError(400, "Description must be text of at most 300 characters");
  }
  return description.trim();
}

// collectionName: "pestCategories" or "serviceCategories"
// hasDescription: true only for service categories
export function createCategoryService(db, collectionName, { hasDescription = false } = {}) {
  const collection = db.collection(collectionName);

  // Turn a Firestore document into a plain object with its id
  const toCategory = (doc) => ({ id: doc.id, ...doc.data() });

  // READ (admin): every category, active and archived, sorted by name
  async function listAll() {
    const snapshot = await collection.get();
    return snapshot.docs
      .map(toCategory)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  // READ (customer form): only active categories, sorted by name.
  // where() only, no orderBy: sorting in JavaScript needs no index (§3 tip).
  async function listActive() {
    const snapshot = await collection.where("status", "==", "active").get();
    return snapshot.docs
      .map(toCategory)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  // CREATE: the ID is made from the name, e.g. "Ants" -> "ants"
  async function create(input = {}) {
    const name = checkName(input.name);
    const id = makeId(name);

    if (!id) {
      throw httpError(400, "Name must contain letters or numbers");
    }

    const category = { name, status: "active" };
    if (hasDescription) {
      category.description = checkDescription(input.description ?? "");
    }

    const ref = collection.doc(id);

    // create() fails if the ID already exists, so we never overwrite
    try {
      await ref.create({
        ...category,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } catch (error) {
      if (error.code === 6 || error.code === "already-exists") {
        throw httpError(409, "A category with this name already exists");
      }
      throw error;
    }

    return { id, ...category };
  }

  // UPDATE: change the name (and description for service categories)
  async function update(id, input = {}) {
    const allowed = hasDescription ? ["name", "description"] : ["name"];
    const keys = Object.keys(input);

    if (keys.length === 0 || keys.some((key) => !allowed.includes(key))) {
      throw httpError(400, `Only these fields can be changed: ${allowed.join(", ")}`);
    }

    const changes = {};
    if ("name" in input) changes.name = checkName(input.name);
    if ("description" in input) changes.description = checkDescription(input.description);

    const ref = collection.doc(id);
    const existing = await ref.get();

    if (!existing.exists) throw httpError(404, "Category not found");
    if (existing.data().status !== "active") throw httpError(409, "Cannot edit an archived category");

    await ref.update({ ...changes, updatedAt: FieldValue.serverTimestamp() });

    const updated = await ref.get();
    return toCategory(updated);
  }

  // ARCHIVE: hide it from the customer form, but keep the record
  async function archive(id) {
    const ref = collection.doc(id);
    const existing = await ref.get();

    if (!existing.exists) throw httpError(404, "Category not found");
    if (existing.data().status === "archived") throw httpError(409, "Category is already archived");

    await ref.update({ status: "archived", updatedAt: FieldValue.serverTimestamp() });
    return { id, status: "archived" };
  }

  // RESTORE: make an archived category active again
  async function restore(id) {
    const ref = collection.doc(id);
    const existing = await ref.get();

    if (!existing.exists) throw httpError(404, "Category not found");
    if (existing.data().status === "active") throw httpError(409, "Category is already active");

    await ref.update({ status: "active", updatedAt: FieldValue.serverTimestamp() });
    return { id, status: "active" };
  }

  return { listAll, listActive, create, update, archive, restore };
}
