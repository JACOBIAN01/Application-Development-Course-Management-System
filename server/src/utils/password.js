const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const SALT_ROUNDS = 10;
const GENERATED_PASSWORD_LENGTH = 12;

function generateRandomPassword() {
  return crypto.randomBytes(GENERATED_PASSWORD_LENGTH).toString("base64url").slice(0, GENERATED_PASSWORD_LENGTH);
}

async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

module.exports = { generateRandomPassword, hashPassword };
