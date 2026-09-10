const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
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

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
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

  if (statusCode === 500) {
    console.error(err);
  }

  res.status(statusCode).json({ error: message });
});

module.exports = app;
