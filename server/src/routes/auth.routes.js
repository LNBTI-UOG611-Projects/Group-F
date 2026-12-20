import { Router } from "express";
import {
  verifyToken,
  verifyTokenFirstStep,
  authorizeRoles,
} from "../middleware/auth.js";
import { registerCustomer } from "../services/register.service.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { googleSignIn } from "../services/googleSignIn.service.js";
import { sendTwoFactorCode, verifyTwoFactorCode } from "../services/twoFactor.service.js";

const router = Router();

// Public: anyone can create a CUSTOMER account (sign-up page).
// Staff accounts are created by the Main Admin, never here.
// At most 10 sign-up attempts per IP address every 15 minutes
const registerLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many sign-up attempts. Please wait 15 minutes and try again.",
});

router.post("/register", registerLimit, async (req, res) => {
  try {
    const data = await registerCustomer(req.body);
    res.status(201).json({
      success: true,
      message: "Account created",
      data,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        data: null,
      });
    }
    console.error("Registration error:", error);
    res.status(500).json({
      success: false,
      message: "Could not create the account. Please try again.",
      data: null,
    });
  }
});

// "Continue with Google" (login and sign-up pages).
// Header: Authorization: Bearer <Firebase ID token from the Google sign-in>
// Body:   {} the first time, or { contactNumber } to finish creating a new customer.
// Answers { needsDetails: true, email, displayName } or { needsDetails: false, profile }.
const googleLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many sign-in attempts. Please wait 15 minutes and try again.",
});

router.post("/google", googleLimit, async (req, res) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const data = await googleSignIn(token, req.body || {});
    res.status(200).json({
      success: true,
      message: data.needsDetails ? "Please add your phone number" : "Signed in with Google",
      data,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message, data: null });
    }
    console.error("Google sign-in error:", error);
    res.status(500).json({ success: false, message: "Could not sign in with Google. Please try again.", data: null });
  }
});

// Available to any active authenticated user.
// Staff who have not entered their emailed code yet can still call this one, so the
// website can tell who they are and show the code screen: twoFactor.verified is false.
router.get("/me", verifyTokenFirstStep, (req, res) => {
  const { twoFactorRequired, twoFactorVerified, authTime, ...profile } = req.user;
  res.status(200).json({
    success: true,
    message: "Authentication successful",
    data: {
      ...profile,
      twoFactor: { required: twoFactorRequired, verified: twoFactorVerified },
    },
  });
});

// ---- 2-step sign-in for staff (emailed code) ----
// Header: Authorization: Bearer <Firebase ID token>  (the person has signed in with their password)
// POST /api/auth/2fa/send    {}            emails a new 6-digit code
// POST /api/auth/2fa/verify  { code }      checks it; afterwards every staff route works
const twoFactorSendLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many code requests. Please wait 15 minutes and try again.",
});
const twoFactorVerifyLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many attempts. Please wait 15 minutes and try again.",
});

function twoFactorFailed(res, error, fallbackMessage) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error("Two-step sign-in error:", error);
  return res.status(500).json({ success: false, message: fallbackMessage, data: null });
}

router.post("/2fa/send", twoFactorSendLimit, verifyTokenFirstStep, async (req, res) => {
  try {
    const data = await sendTwoFactorCode(req.user);
    res.status(200).json({ success: true, message: "We have emailed you a code", data });
  } catch (error) {
    twoFactorFailed(res, error, "Could not send the code. Please try again.");
  }
});

router.post("/2fa/verify", twoFactorVerifyLimit, verifyTokenFirstStep, async (req, res) => {
  try {
    const data = await verifyTwoFactorCode({ ...req.user, code: req.body?.code });
    res.status(200).json({ success: true, message: "Signed in", data });
  } catch (error) {
    twoFactorFailed(res, error, "Could not check the code. Please try again.");
  }
});

// Available only to Sub Admin users
router.get(
  "/sub-admin-test",
  verifyToken,
  authorizeRoles("sub_admin"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome to the Sub Admin API",
      data: req.user,
    });
  }
);

export default router;