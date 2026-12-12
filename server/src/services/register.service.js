// Customer sign-up (self-registration).
// Creates three linked records, the same shape as the seeded test customer:
//   1. a Firebase Authentication account (email + password)
//   2. customers/{customerId}: userUid, displayName, contactNumber, status
//   3. users/{uid}: email, displayName, role "customer", status "active", customerId
// Only CUSTOMER accounts can be created here. Staff accounts are created by the Main Admin.
import { FieldValue } from "firebase-admin/firestore";
import { auth, db } from "../config/firebaseAdmin.js";

// An error that carries the HTTP status code the route should send
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9]{9,12}$/; // e.g. 0771234567 or +94771234567

function checkInput(input) {
  const displayName = typeof input.displayName === "string" ? input.displayName.trim().replace(/\s+/g, " ") : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const contactNumber = typeof input.contactNumber === "string" ? input.contactNumber.replace(/[\s-]/g, "") : "";
  const password = typeof input.password === "string" ? input.password : "";

  if (displayName.length < 2 || displayName.length > 80) {
    throw httpError(400, "Full name must be 2 to 80 characters");
  }
  if (!EMAIL_PATTERN.test(email)) {
    throw httpError(400, "Enter a valid email address");
  }
  if (!PHONE_PATTERN.test(contactNumber)) {
    throw httpError(400, "Enter a valid phone number, e.g. 0771234567");
  }
  if (password.length < 8 || password.length > 128) {
    throw httpError(400, "Password must be at least 8 characters");
  }

  return { displayName, email, contactNumber, password };
}

export async function registerCustomer(input = {}) {
  const { displayName, email, contactNumber, password } = checkInput(input);

  // 1. Create the login account (Firebase refuses an email that is already used)
  let account;
  try {
    account = await auth.createUser({ email, password, displayName });
  } catch (error) {
    if (error.code === "auth/email-already-exists") {
      throw httpError(409, "An account with this email already exists");
    }
    if (error.code === "auth/invalid-email") throw httpError(400, "Enter a valid email address");
    if (error.code === "auth/invalid-password") throw httpError(400, "Password must be at least 8 characters");
    throw error;
  }

  // 2 + 3. Save the customer record and the user profile together (both or neither)
  const customerRef = db.collection("customers").doc(); // new random ID
  const userRef = db.collection("users").doc(account.uid);
  const now = FieldValue.serverTimestamp();

  const batch = db.batch();
  batch.set(customerRef, {
    userUid: account.uid,
    displayName,
    contactNumber,
    status: "active",
    createdAt: now,
    updatedAt: now,
  });
  batch.set(userRef, {
    email,
    displayName,
    role: "customer", // always customer: the browser can't choose a role
    status: "active",
    customerId: customerRef.id,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    // Saving failed: remove the login account so the email can be used again
    await auth.deleteUser(account.uid).catch(() => {});
    throw error;
  }

  return {
    uid: account.uid,
    email,
    displayName,
    role: "customer",
    customerId: customerRef.id,
  };
}
