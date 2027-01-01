import "dotenv/config";
import express from "express";
import cors from "cors";

import { securityHeaders } from "./middleware/securityHeaders.js";
import { rateLimit } from "./middleware/rateLimit.js";

import authRoutes from "./routes/auth.routes.js";
import feedbackRoutes from "./routes/feedback.routes.js"; // Yasasmi
import settingsRoutes from "./routes/settings.routes.js"; // Yasasmi
import { createAuditLog } from "./middleware/auditLog.js";
import { db } from "./config/firebaseAdmin.js";
import notificationsRoutes from "./routes/notifications.routes.js"; // Yasasmi (the bell, every role)
import privacyRoutes from "./routes/privacy.routes.js"; // Yasasmi (consent, my data, requests; every role)
import categoriesRoutes from "./routes/categories.routes.js"; // Yasasmi
import adminRoutes from "./routes/admin.routes.js"; // Yasasmi
import subAdminRoutes from "./routes/subAdmin.routes.js"; // Sunera
import customerRoutes from "./routes/customer.routes.js"; // Dulni
import employeeRoutes from "./routes/employee.routes.js"; // Sasindi

const app = express();

// Do not tell the world which framework we use
app.disable("x-powered-by");

// Behind a hosting proxy (Render, Railway ...) every visitor looks like the same IP,
// which would make the rate limits below hit everybody at once. Set TRUST_PROXY=1 in
// the server's environment when deployed behind one proxy. Locally leave it unset.
if (process.env.TRUST_PROXY) {
  const hops = process.env.TRUST_PROXY;
  app.set("trust proxy", /^\d+$/.test(hops) ? Number(hops) : hops);
}

app.use(securityHeaders);

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  })
);

// Bodies bigger than 100 kb are refused with 413 (same size Express uses by default,
// written out so nobody raises it by accident)
app.use(express.json({ limit: "100kb" }));

// A generous limit for the whole API (normal use stays far below it). Sign-up, Google
// sign-in and the emailed code have their own, stricter limits in auth.routes.js.
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_API_MAX) || 1500,
    message: "Too many requests. Please wait a few minutes and try again.",
  })
);

// Records who changed what (see middleware/auditLog.js). Must come before the routes.
app.use("/api", createAuditLog(db));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "PCI Colombo API is running",
    data: null,
  });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Backend is working correctly",
    data: null,
  });
});

// One router per member (INTERIM_PLAN section 5).
// Each member only edits their own router file, never this file.
app.use("/api/auth", authRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/privacy", privacyRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/sub-admin", subAdminRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/employee", employeeRoutes);

// Unknown address: reply with JSON instead of Express's HTML page
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    data: null,
  });
});

// Unexpected error anywhere: reply with JSON in our standard format
// (Express knows this is an error handler because it has 4 parameters)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.status ? err.message : "Internal server error",
    data: null,
  });
});

// The automatic tests (server/test) load this file and start their own listener,
// so the real one is skipped when NODE_ENV is "test".
if (process.env.NODE_ENV !== "test") {
  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`PCI Colombo server running on port ${PORT}`);
  });
}

export default app;