import "dotenv/config";
import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.routes.js";
import feedbackRoutes from "./routes/feedback.routes.js"; // Yasasmi
import settingsRoutes from "./routes/settings.routes.js"; // Yasasmi
import categoriesRoutes from "./routes/categories.routes.js"; // Yasasmi
import adminRoutes from "./routes/admin.routes.js"; // Yasasmi
import subAdminRoutes from "./routes/subAdmin.routes.js"; // Sunera
import customerRoutes from "./routes/customer.routes.js"; // Dulni
import employeeRoutes from "./routes/employee.routes.js"; // Sasindi

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  })
);

app.use(express.json());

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

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`PCI Colombo server running on port ${PORT}`);
});