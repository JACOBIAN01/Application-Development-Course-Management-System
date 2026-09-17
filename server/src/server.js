require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5001;

// Auth tokens are signed/verified with this secret (authService.js, middleware/auth.js).
// A missing or weak secret would let JWTs be forged, so fail fast rather than let it
// surface later as a confusing auth bug.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be set to a string of at least 32 characters.");
  process.exit(1);
}

connectDB()
  .then(() => {
    console.log("Connected to MongoDB");
    console.log(
      `NODE_ENV=${process.env.NODE_ENV || "(unset)"} cookieMode=${
        process.env.NODE_ENV === "production" ? "sameSite=none;secure" : "sameSite=lax"
      }`
    );
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to connect to MongoDB:", error.message);
    process.exit(1);
  });
