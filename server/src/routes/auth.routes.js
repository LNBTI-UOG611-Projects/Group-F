import { Router } from "express";
import {
  verifyToken,
  authorizeRoles,
} from "../middleware/auth.js";
import { registerCustomer } from "../services/register.service.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { googleSignIn } from "../services/googleSignIn.service.js";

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

// Available to any active authenticated user
router.get("/me", verifyToken, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authentication successful",
    data: req.user,
  });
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