// File: server.js
"use strict";

// Load environment variables
require("dotenv").config();

// Core deps
const express = require("express");
const pdfController = require("./controllers/pdfController");
const { generateText } = require("./controllers/geminiController");

const app = express();
const port = process.env.PORT || 5001;

// Simple async wrapper so async route errors are forwarded to next()
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// CORS origin from env or default to localhost:3000 (adjust for production)
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const cors = require("cors");
app.use(cors({ origin: "http://localhost:3000", methods: ["GET", "POST"], credentials: true }));

// Parse incoming JSON and urlencoded payloads
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));

// Basic request logging (keeps console tidy)
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

// Health check
app.get("/", (req, res) => {
  res.send("✅ Backend is running");
});

// Routes
app.use("/pdf", pdfController);
// Wrap generateText with asyncHandler to catch thrown errors / rejections
app.post("/generate-text", asyncHandler(generateText));

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Not Found" });
});

// Central error handler — returns JSON for clients and logs server-side
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err && err.stack ? err.stack : err);
  const status = err && err.statusCode ? err.statusCode : 500;
  const message = err && err.message ? err.message : "Internal Server Error";
  res.status(status).json({ error: message });
});

// Global process handlers (log and attempt graceful shutdown)
process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
  // Don't attempt to continue running -- exit after logging
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

// Start server and handle graceful shutdown signals
const server = app.listen(port, () => {
  console.log(`🚀 Server listening at http://localhost:${port} (CLIENT_ORIGIN=${clientOrigin})`);
});

const gracefulShutdown = (signal) => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  server.close(() => {
    console.log("Closed out remaining connections.");
    process.exit(0);
  });
  // Force exit after 10s if still not closed
  setTimeout(() => {
    console.warn("Could not close connections in time, forcing shutdown.");
    process.exit(1);
  }, 10_000).unref();
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

module.exports = app;
