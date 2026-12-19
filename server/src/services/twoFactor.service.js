// 2-step sign-in with an emailed code. Owner: Yasasmi.
//
// Who must use it: staff (Main Admin, Sub Admin, Employee). Customers are not asked.
//
// How it works:
//  1. The person signs in with email + password (Firebase). The Firebase token has an
//     "auth_time": the moment of that password sign-in. It stays the same when the
//     token is renewed, and changes when the person signs in again.
//  2. sendTwoFactorCode() emails a 6-digit code. Only a hash of the code is stored.
//  3. verifyTwoFactorCode() checks the code. If correct, we save "this person passed
//     step 2 for the sign-in with this auth_time" in twoFactorSessions.
//  4. verifyToken (middleware/auth.js) refuses every staff request whose sign-in has
//     no such record. So the code screen cannot be skipped by typing a web address.
//
// Collections (only the server reads/writes them; firestore.rules blocks the browser):
//   twoFactorCodes/{uid}              the code waiting to be entered
//   twoFactorSessions/{uid}_{authTime} proof that step 2 was passed
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { db } from "../config/firebaseAdmin.js";
import { sendMail } from "../config/mailer.js";

export const STAFF_ROLES = ["main_admin", "sub_admin", "employee"];

const CODE_MINUTES = 10; // a code stops working after this
const MAX_TRIES = 5; // wrong guesses allowed per code
const RESEND_SECONDS = 60; // wait this long before asking for another code
const MAX_CODES_PER_HOUR = 10; // codes one account can ask for in an hour
const SESSION_HOURS = 12; // after this the staff member enters a new code

export function roleNeedsTwoFactor(role) {
  return STAFF_ROLES.includes(role);
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function hashCode(code, salt) {
  return createHash("sha256").update(`${salt}:${code}`).digest("hex");
}

// "sunera@example.com" -> "s*****@example.com"
function maskEmail(email) {
  const [name, domain] = String(email).split("@");
  if (!domain) return "your email";
  return `${name[0]}${"*".repeat(Math.max(name.length - 1, 3))}@${domain}`;
}

// ---- Has this sign-in already passed step 2? ----
// A short memory cache means we do not read the database on every single request.
const verifiedCache = new Map(); // "uid:authTime" -> expires (ms)

function sessionId(uid, authTime) {
  return `${uid}_${authTime}`;
}

export async function isTwoFactorVerified(uid, authTime) {
  if (!authTime) return false;

  const key = `${uid}:${authTime}`;
  const cached = verifiedCache.get(key);
  if (cached && cached > Date.now()) return true;
  verifiedCache.delete(key);

  const snap = await db.collection("twoFactorSessions").doc(sessionId(uid, authTime)).get();
  if (!snap.exists) return false;

  const expiresMs = snap.data().expiresAt.toMillis();
  if (expiresMs <= Date.now()) return false;

  verifiedCache.set(key, expiresMs);
  return true;
}

// ---- Step 2a: email a new code ----
export async function sendTwoFactorCode({ uid, email, role, authTime }) {
  if (!roleNeedsTwoFactor(role)) {
    throw httpError(400, "Two-step verification is not needed for this account.");
  }

  const ref = db.collection("twoFactorCodes").doc(uid);
  const existing = await ref.get();
  const old = existing.exists ? existing.data() : null;
  const now = Date.now();

  // Not again too fast. (A brand-new sign-in may ask straight away: the code sent for the
  // earlier sign-in no longer works for it. The hourly limit below still protects the inbox.)
  if (old?.lastSentAt && old.authTime === authTime) {
    const waitSeconds = Math.ceil((old.lastSentAt.toMillis() + RESEND_SECONDS * 1000 - now) / 1000);
    if (waitSeconds > 0) {
      throw httpError(429, `Please wait ${waitSeconds} seconds before asking for a new code.`);
    }
  }

  // Not too many in one hour
  let windowStart = old?.windowStart?.toMillis() ?? now;
  let sendCount = old?.sendCount ?? 0;
  if (now - windowStart >= 60 * 60 * 1000) {
    windowStart = now;
    sendCount = 0;
  }
  if (sendCount >= MAX_CODES_PER_HOUR) {
    throw httpError(429, "Too many codes were requested. Please try again in an hour.");
  }

  // A fresh 6-digit code. Only a salted hash is stored, never the code itself.
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  const salt = randomBytes(16).toString("hex");

  await ref.set({
    codeHash: hashCode(code, salt),
    salt,
    authTime,
    attempts: 0,
    expiresAt: Timestamp.fromMillis(now + CODE_MINUTES * 60 * 1000),
    lastSentAt: Timestamp.fromMillis(now),
    windowStart: Timestamp.fromMillis(windowStart),
    sendCount: sendCount + 1,
  });

  // For testing only: OTP_REDIRECT_TO sends every code to one inbox (our demo staff
  // accounts use fake addresses that cannot receive email).
  const redirect = (process.env.OTP_REDIRECT_TO || "").trim();
  const to = redirect || email;

  try {
    await sendMail({
      to,
      subject: redirect
        ? `PCI Colombo sign-in code for ${email}`
        : "Your PCI Colombo sign-in code",
      text:
        `Your PCI Colombo sign-in code is: ${code}\n\n` +
        `It works for ${CODE_MINUTES} minutes. Enter it on the sign-in page to finish signing in.\n\n` +
        `If you did not try to sign in, do not share this code. Please tell the Main Admin.\n\n` +
        `PCI Colombo (Pvt) Ltd`,
    });
  } catch (error) {
    // The email did not go out: remove the code so the person can try again straight away
    await ref.delete();
    throw error;
  }

  return {
    sentTo: maskEmail(to),
    expiresInMinutes: CODE_MINUTES,
    resendAfterSeconds: RESEND_SECONDS,
  };
}

// ---- Step 2b: check the code ----
export async function verifyTwoFactorCode({ uid, role, authTime, code }) {
  if (!roleNeedsTwoFactor(role)) {
    throw httpError(400, "Two-step verification is not needed for this account.");
  }

  const cleaned = String(code ?? "").replace(/\s/g, "");
  if (!/^[0-9]{6}$/.test(cleaned)) {
    throw httpError(400, "Please enter the 6-digit code from the email.");
  }

  const ref = db.collection("twoFactorCodes").doc(uid);
  const sessionRef = db.collection("twoFactorSessions").doc(sessionId(uid, authTime));

  // One transaction, so several quick guesses at once cannot get around the try limit.
  // (Problems are returned, not thrown, so the "wrong guess" count is still saved.)
  const outcome = await db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists) return { problem: "none" };

    const saved = snap.data();
    if (saved.expiresAt.toMillis() <= Date.now() || saved.authTime !== authTime) {
      t.delete(ref);
      return { problem: "expired" };
    }
    if (saved.attempts >= MAX_TRIES) return { problem: "locked" };

    const given = Buffer.from(hashCode(cleaned, saved.salt), "hex");
    const wanted = Buffer.from(saved.codeHash, "hex");
    const matches = given.length === wanted.length && timingSafeEqual(given, wanted);

    if (!matches) {
      t.update(ref, { attempts: saved.attempts + 1 });
      return { problem: "wrong", triesLeft: MAX_TRIES - saved.attempts - 1 };
    }

    // Correct: the code is used up, and this sign-in is marked as verified
    t.delete(ref);
    t.set(sessionRef, {
      uid,
      authTime,
      verifiedAt: Timestamp.now(),
      expiresAt: Timestamp.fromMillis(Date.now() + SESSION_HOURS * 60 * 60 * 1000),
    });
    return { ok: true };
  });

  if (outcome.ok) {
    verifiedCache.set(`${uid}:${authTime}`, Date.now() + SESSION_HOURS * 60 * 60 * 1000);
    return { verified: true };
  }

  switch (outcome.problem) {
    case "none":
      throw httpError(400, "There is no active code. Please ask for a new code.");
    case "expired":
      throw httpError(400, "That code has expired. Please ask for a new code.");
    case "locked":
      throw httpError(429, "Too many wrong codes. Please ask for a new code.");
    default:
      throw httpError(
        400,
        outcome.triesLeft > 0
          ? `That code is not correct. ${outcome.triesLeft} ${outcome.triesLeft === 1 ? "try" : "tries"} left.`
          : "That code is not correct. Please ask for a new code."
      );
  }
}
