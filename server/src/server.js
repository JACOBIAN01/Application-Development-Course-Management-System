require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { startSyncScheduler } = require("./services/syncScheduler");

const PORT = process.env.PORT || 5001;

connectDB()
  .then(() => {
    console.log("Connected to MongoDB");
    startSyncScheduler();
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to connect to MongoDB:", error.message);
    process.exit(1);
  });
