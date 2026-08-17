const mongoose = require("mongoose");
require("../models");

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  await mongoose.connect(uri);

  // Mongoose builds indexes in the background by default, so a write can
  // race ahead of an index that hasn't finished building yet. Awaiting
  // init() for every registered model guarantees uniqueness constraints
  // (one project per type, no duplicate commits) are active before the
  // app starts serving requests.
  await Promise.all(
    mongoose.modelNames().map((name) => mongoose.model(name).init())
  );
}

module.exports = connectDB;
