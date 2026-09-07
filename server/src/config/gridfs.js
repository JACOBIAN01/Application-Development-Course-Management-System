const mongoose = require("mongoose");

// Lazy singleton - must only be constructed after mongoose.connect() has
// resolved (connection.db doesn't exist before then), so this is a getter
// rather than a module-load-time value.
let bucket = null;

function getExecutableBucket() {
  if (!bucket) {
    bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "executables" });
  }
  return bucket;
}

module.exports = { getExecutableBucket };
