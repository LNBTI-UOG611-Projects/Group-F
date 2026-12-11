// Owner: Yasasmi (Main Admin). User management.
//   - list every user (customers, sub admins, employees, admins)
//   - create STAFF accounts: Sub Admin or Employee (customers sign up themselves)
//   - archive / restore a user (records are never deleted)
// Data shapes follow INTERIM_PLAN §3 (users, customers, employees).
import { FieldValue } from "firebase-admin/firestore";
import { auth, db } from "../config/firebaseAdmin.js";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const STAFF_ROLES = ["sub_admin", "employee"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9]{9,12}$/;

// The collection that holds the extra record for a role (if any)
function linkedRecord(user) {
  if (user.role === "customer" && user.customerId) return db.collection("customers").doc(user.customerId);
  if (user.role === "employee" && user.employeeId) return db.collection("employees").doc(user.employeeId);
  return null;
}

// READ: all users, with phone (customers) or employee code (employees)
async function listUsers() {
  const [users, customers, employees] = await Promise.all([
    db.collection("users").get(),
    db.collection("customers").get(),
    db.collection("employees").get(),
  ]);

  const customerById = Object.fromEntries(customers.docs.map((d) => [d.id, d.data()]));
  const employeeById = Object.fromEntries(employees.docs.map((d) => [d.id, d.data()]));

  return users.docs
    .map((doc) => {
      const u = doc.data();
      return {
        uid: doc.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        status: u.status,
        customerId: u.customerId || null,
        employeeId: u.employeeId || null,
        contactNumber: customerById[u.customerId]?.contactNumber || employeeById[u.employeeId]?.contactNumber || null,
        employeeCode: employeeById[u.employeeId]?.employeeCode || null,
      };
    })
    .sort((a, b) => (a.displayName || "").localeCompare(b.displayName || ""));
}

// "EMP-004": one more than the number of employees so far
async function nextEmployeeCode() {
  const snapshot = await db.collection("employees").get();
  return `EMP-${String(snapshot.size + 1).padStart(3, "0")}`;
}

// CREATE: a staff account (login + users profile, and an employees record for employees)
async function createStaff(input = {}) {
  const role = input.role;
  const displayName = typeof input.displayName === "string" ? input.displayName.trim().replace(/\s+/g, " ") : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const contactNumber = typeof input.contactNumber === "string" ? input.contactNumber.replace(/[\s-]/g, "") : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (!STAFF_ROLES.includes(role)) throw httpError(400, "Role must be Sub Admin or Employee");
  if (displayName.length < 2 || displayName.length > 80) throw httpError(400, "Full name must be 2 to 80 characters");
  if (!EMAIL_PATTERN.test(email)) throw httpError(400, "Enter a valid email address");
  if (contactNumber && !PHONE_PATTERN.test(contactNumber)) throw httpError(400, "Enter a valid phone number, e.g. 0771234567");
  if (password.length < 8) throw httpError(400, "Temporary password must be at least 8 characters");

  let account;
  try {
    account = await auth.createUser({ email, password, displayName });
  } catch (error) {
    if (error.code === "auth/email-already-exists") throw httpError(409, "An account with this email already exists");
    if (error.code === "auth/invalid-email") throw httpError(400, "Enter a valid email address");
    throw error;
  }

  const now = FieldValue.serverTimestamp();
  const userRef = db.collection("users").doc(account.uid);
  const profile = { email, displayName, role, status: "active", createdAt: now, updatedAt: now };
  const batch = db.batch();
  let employeeCode = null;

  if (role === "employee") {
    const employeeRef = db.collection("employees").doc();
    employeeCode = await nextEmployeeCode();
    batch.set(employeeRef, {
      userUid: account.uid,
      fullName: displayName,
      employeeCode,
      contactNumber: contactNumber || null,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    profile.employeeId = employeeRef.id;
  }

  batch.set(userRef, profile);

  try {
    await batch.commit();
  } catch (error) {
    await auth.deleteUser(account.uid).catch(() => {}); // undo the login account
    throw error;
  }

  return {
    uid: account.uid,
    email,
    displayName,
    role,
    status: "active",
    employeeId: profile.employeeId || null,
    employeeCode,
    contactNumber: contactNumber || null,
  };
}

// ARCHIVE / RESTORE: change the status of the user and its linked record together.
// An archived user can't log in: verifyToken refuses accounts that are not "active".
async function setStatus(uid, status, currentUid) {
  if (uid === currentUid) throw httpError(409, "You cannot change your own account");

  const userRef = db.collection("users").doc(uid);
  const userDoc = await userRef.get();
  if (!userDoc.exists) throw httpError(404, "User not found");

  const user = userDoc.data();
  if (user.status === status) {
    throw httpError(409, status === "archived" ? "User is already archived" : "User is already active");
  }

  const now = FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.update(userRef, { status, updatedAt: now });
  const linked = linkedRecord(user);
  if (linked) batch.update(linked, { status, updatedAt: now });
  await batch.commit();

  return { uid, status };
}

export function createUsersService() {
  return {
    listUsers,
    createStaff,
    archiveUser: (uid, currentUid) => setStatus(uid, "archived", currentUid),
    restoreUser: (uid, currentUid) => setStatus(uid, "active", currentUid),
  };
}
