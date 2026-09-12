require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5001;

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
