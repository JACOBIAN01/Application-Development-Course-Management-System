const crypto = require("crypto");
const AppError = require("../utils/AppError");

// Server-to-server auth for the external sync trigger (e.g. a Render Cron
// Job) - there's no logged-in user in that context, so this checks a
// shared secret instead of the usual JWT cookie.
function requireSyncSecret(req, res, next) {
  const expected = process.env.SYNC_TRIGGER_SECRET;

  if (!expected) {
    // Fail closed: never let this endpoint run unprotected just because a
    // deployment forgot to configure the secret.
    return next(new AppError("Sync trigger is not configured.", 503, "NOT_CONFIGURED"));
  }

  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(req.get("X-Sync-Secret") || "");

  const isValid =
    expectedBuffer.length === providedBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, providedBuffer);

  if (!isValid) {
    return next(new AppError("Unauthorized.", 401));
  }

  next();
}

module.exports = requireSyncSecret;
