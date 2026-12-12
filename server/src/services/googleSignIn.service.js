// "Continue with Google" (supervisor request). Owner: Yasasmi.
// The browser signs in with Google through Firebase, then sends us the Firebase ID token.
//   - Someone who already has a profile (users/{uid}) is simply logged in.
//   - Someone new becomes a CUSTOMER. Google does not give us a phone number, so the first
//     call answers { needsDetails: true } and the page asks for it; the second call (with
//     contactNumber) creates customers/{id} + users/{uid}, the same shape as the sign-up page.
// Staff accounts are never created here: they are created by the Main Admin.
import { FieldValue } from "firebase-admin/firestore";
import { auth, db } from "../config/firebaseAdmin.js";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const PHONE_PATTERN = /^\+?[0-9]{9,12}$/; // same rule as the sign-up page

// The profile the browser keeps (same fields as GET /api/auth/me)
function toProfile(uid, email, profile, customerId) {
  return {
    uid,
    email,
    role: profile.role,
    customerId: customerId ?? profile.customerId ?? null,
    employeeId: profile.employeeId ?? null,
  };
}

// idToken: the Firebase ID token from the Authorization header
// input:   {} the first time, { contactNumber } to finish creating a new customer
export async function googleSignIn(idToken, input = {}) {
  if (!idToken) throw httpError(401, "Authentication token is required");

  let decoded;
  try {
    decoded = await auth.verifyIdToken(idToken);
  } catch {
    throw httpError(401, "Invalid or expired authentication token");
  }

  // Only a real Google sign-in with a verified email is accepted here
  if (decoded.firebase?.sign_in_provider !== "google.com") {
    throw httpError(400, "Please use the Continue with Google button");
  }
  if (!decoded.email || decoded.email_verified !== true) {
    throw httpError(400, "Your Google account email is not verified");
  }

  const uid = decoded.uid;
  const email = decoded.email.toLowerCase();
  const userRef = db.collection("users").doc(uid);
  const userDoc = await userRef.get();

  // 1. Already has a profile: log in (archived accounts are refused, like the normal login)
  if (userDoc.exists) {
    const profile = userDoc.data();
    if (profile.status !== "active") throw httpError(403, "User account is not active");
    return { needsDetails: false, profile: toProfile(uid, email, profile) };
  }

  // Name from Google (2 to 80 characters), or the start of the email
  let displayName = (decoded.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (displayName.length < 2) displayName = email.split("@")[0].slice(0, 80);
  if (displayName.length < 2) displayName = "Customer";

  // 2. New person, no phone number yet: ask the page for it
  if (input.contactNumber === undefined) {
    return { needsDetails: true, email, displayName };
  }

  // 3. New person with a phone number: create the customer account
  const contactNumber = typeof input.contactNumber === "string" ? input.contactNumber.replace(/[\s-]/g, "") : "";
  if (!PHONE_PATTERN.test(contactNumber)) {
    throw httpError(400, "Enter a valid phone number, e.g. 0771234567");
  }

  const customerRef = db.collection("customers").doc(); // new random ID
  const now = FieldValue.serverTimestamp();

  // In a transaction, so pressing the button twice can't create two customers
  await db.runTransaction(async (transaction) => {
    const again = await transaction.get(userRef);
    if (again.exists) throw httpError(409, "This account already exists. Please sign in again.");

    transaction.set(customerRef, {
      userUid: uid,
      displayName,
      contactNumber,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    transaction.set(userRef, {
      email,
      displayName,
      role: "customer", // always customer: the browser can't choose a role
      status: "active",
      customerId: customerRef.id,
      signInMethod: "google",
      createdAt: now,
      updatedAt: now,
    });
  });

  return {
    needsDetails: false,
    profile: toProfile(uid, email, { role: "customer" }, customerRef.id),
  };
}
