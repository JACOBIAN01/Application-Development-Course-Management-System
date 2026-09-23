const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const authRoutes = require("./routes/authRoutes");
const projectRoutes = require("./routes/projectRoutes");
const teamRoutes = require("./routes/teamRoutes");
const problemStatementRoutes = require("./routes/problemStatementRoutes");
const vivaRoutes = require("./routes/vivaRoutes");
const studentRoutes = require("./routes/studentRoutes");
const userRoutes = require("./routes/userRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const campusRoutes = require("./routes/campusRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const internalRoutes = require("./routes/internalRoutes");
const marksRoutes = require("./routes/marksRoutes");

const app = express();

// Render puts the app behind exactly one reverse proxy - without this,
// req.ip resolves to that proxy's address for every request, so the
// /api/auth rate limiter below would key ALL clients into a single shared
// bucket instead of one per real client IP. `true` would trust the whole
// (spoofable) X-Forwarded-For chain, so trust only that one hop.
app.set("trust proxy", 1);

app.use(helmet());

// CLIENT_ORIGIN is a comma-separated list so a preview/staging frontend
// (e.g. a Vercel PR preview URL) can be added without a code change.
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // No Origin header means a non-browser caller (server-to-server, curl, health checks).
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// Auth endpoints have no other brute-force protection (no account lockout),
// so this throttles by IP to prevent unlimited password-guessing/mass-registration.
// Temporarily not applied anywhere: a blanket mount on /api/auth shared its
// bucket with GET /me (called on every page load), which was locking out
// groups of students behind a shared IP. Kept here, unused, to be reattached
// with per-route scoping (e.g. only /login and /register) later.
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    nodeEnv: process.env.NODE_ENV || null,
    cookieSecure: process.env.NODE_ENV === "production",
    allowedOrigins,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/problem-statements", problemStatementRoutes);
app.use("/api/viva", vivaRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/users", userRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/campuses", campusRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/internal", internalRoutes);
app.use("/api/marks", marksRoutes);

app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = statusCode === 500 ? "Something went wrong. Please try again." : err.message;

  // A short id ties the generic message shown to the client back to the
  // full error logged here, without exposing internals to the response.
  const requestId = crypto.randomUUID().slice(0, 8);
  const logPrefix = `[${requestId}] ${req.method} ${req.originalUrl} -> ${statusCode}${
    err.code ? ` (${err.code})` : ""
  }`;

  if (statusCode === 500) {
    console.error(logPrefix, err);
  } else {
    console.warn(logPrefix, err.message);
  }

  res.status(statusCode).json({ error: message, requestId });
});

module.exports = app;
