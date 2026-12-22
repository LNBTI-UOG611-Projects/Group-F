import "dotenv/config";
import { auth, db } from "../config/firebaseAdmin.js";
import { isTwoFactorVerified, roleNeedsTwoFactor } from "../services/twoFactor.service.js";

// Step 1: Verify the Firebase ID token.
// Staff (Main Admin, Sub Admin, Employee) must also have passed the emailed code
// (2-step sign-in). That is checked here, so no staff route can be reached without it.
// Only the 2-step routes and GET /api/auth/me use verifyTokenFirstStep, which skips
// that check (the person has to be able to ask for and enter the code).
function makeVerifier({ requireTwoFactor }) {
  return async function verify(req, res, next) {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required",
        data: null,
      });
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required",
        data: null,
      });
    }

    try {
      const decodedToken = await auth.verifyIdToken(token);

      // Find the user profile in Firestore
      const userDoc = await db
        .collection("users")
        .doc(decodedToken.uid)
        .get();

      if (!userDoc.exists) {
        return res.status(403).json({
          success: false,
          message: "User profile not found",
          data: null,
        });
      }

      const profile = userDoc.data();

      if (profile.status !== "active") {
        return res.status(403).json({
          success: false,
          message: "User account is not active",
          data: null,
        });
      }

      // 2-step sign-in: auth_time = when this person typed their password
      const twoFactorRequired = roleNeedsTwoFactor(profile.role);
      const twoFactorVerified = twoFactorRequired
        ? await isTwoFactorVerified(decodedToken.uid, decodedToken.auth_time)
        : true;

      if (requireTwoFactor && !twoFactorVerified) {
        return res.status(403).json({
          success: false,
          message: "Two-step verification is required. Please enter the code sent to your email.",
          code: "TWO_FACTOR_REQUIRED",
          data: null,
        });
      }

      req.user = {
        uid: decodedToken.uid,
        email: decodedToken.email,
        role: profile.role,
        customerId: profile.customerId || null, // only customers have this
        employeeId: profile.employeeId || null, // only employees have this
        twoFactorRequired,
        twoFactorVerified,
        authTime: decodedToken.auth_time,
      };

      next();
    } catch (error) {
      if (
        String(error.code ?? "").startsWith("auth/")
      ) {
        return res.status(401).json({
          success: false,
          message: "Invalid or expired authentication token",
          data: null,
        });
      }

      console.error("Authentication error:", error.message);

      return res.status(500).json({
        success: false,
        message: "Authentication service unavailable",
        data: null,
      });
    }
  };
}

export const verifyToken = makeVerifier({ requireTwoFactor: true });
export const verifyTokenFirstStep = makeVerifier({ requireTwoFactor: false });

// Step 2: Authorize users based on their roles
export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
        data: null,
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Insufficient permissions.",
        data: null,
      });
    }

    next();
  };
}