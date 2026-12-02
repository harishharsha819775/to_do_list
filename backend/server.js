const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const cors = require("cors");
const express = require("express");
const mongoose = require("mongoose");
const Task = require("./models/Task");
const Subject = require("./models/Subject");
const taskRoutes = require("./routes/taskRoutes");
const subjectRoutes = require("./routes/subjectRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const { ApiError } = require("./utils/validation");

const app = express();
const port = Number(process.env.PORT) || 5000;
const host = process.env.HOST || "127.0.0.1";
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || "http://localhost:5000,http://127.0.0.1:5000")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean)
);
const frontendDirectory = path.join(__dirname, "..", "frontend");

app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new ApiError(403, "This origin is not allowed by the CORS policy."));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type"]
}));
app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "database_unavailable"
  });
});
app.use("/api/tasks", taskRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api", (req, res, next) => {
  next(new ApiError(404, "API endpoint not found."));
});
app.use(express.static(frontendDirectory));

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error.code === 11000) {
    res.status(409).json({ error: "A record with that value already exists." });
    return;
  }
  if (error.name === "ValidationError") {
    res.status(400).json({ error: "Request validation failed." });
    return;
  }
  if (error.name === "CastError") {
    res.status(400).json({ error: "A supplied ID or value is invalid." });
    return;
  }
  if (error instanceof SyntaxError && Object.prototype.hasOwnProperty.call(error, "body")) {
    res.status(400).json({ error: "Request body must contain valid JSON." });
    return;
  }

  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 500
      ? error.statusCode
      : 500;
  if (status >= 500) {
    console.error("Request failed:", error);
    res.status(status).json({ error: "An unexpected server error occurred." });
    return;
  }
  res.status(status).json({ error: error.message || "Request failed." });
});

async function seedInitialSubjects() {
  if (await Subject.estimatedDocumentCount() !== 0) return;
  await Subject.insertMany([
    { name: "Mathematics" },
    { name: "Biology" },
    { name: "History" },
    { name: "Literature" }
  ]);
  console.info("Created the default StudyFlow subjects.");
}

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required. Copy backend/.env.example to backend/.env and configure it.");
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000
  });
  await seedInitialSubjects();

  const server = app.listen(port, host, () => {
    console.info(`StudyFlow is running at http://localhost:${port}`);
  });

  mongoose.connection.on("error", error => {
    console.error("MongoDB connection error:", error.message);
  });
  mongoose.connection.on("disconnected", () => {
    console.error("MongoDB disconnected. Database-backed requests may fail until it reconnects.");
  });

  const shutdown = signal => {
    console.info(`${signal} received; closing StudyFlow.`);
    server.close(async error => {
      if (error) {
        console.error("Could not close the HTTP server cleanly:", error);
        process.exitCode = 1;
      }
      await mongoose.disconnect();
    });
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

if (require.main === module) {
  start().catch(error => {
    console.error("StudyFlow could not start:", error.message);
    process.exitCode = 1;
  });
}

module.exports = app;
