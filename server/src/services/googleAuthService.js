const { OAuth2Client } = require("google-auth-library");
const AppError = require("../utils/AppError");

// Isolated integration boundary for Google's identity API, mirroring
// googleSheetsClient.js's role - business logic (authService) never talks
// to Google directly (see .claude/rules/integrations.md).
let client = null;

function getClient() {
  if (!client) {
    client = new OAuth2Client(process.env.GOOGLE_OAUTH_CLIENT_ID);
  }
  return client;
}

// Verifies a Google Identity Services credential (ID token) and extracts
// exactly what authService.findOrCreateFromGoogle needs. Rejects unless
// Google itself confirms the email is verified - this is the property
// that makes domain-based role assignment finally safe (see
// authService.isVerifiedInstructorEmail).
async function verifyGoogleToken(credential) {
  if (!credential) {
    throw new AppError("A Google credential is required.", 400);
  }
  if (!process.env.GOOGLE_OAUTH_CLIENT_ID) {
    throw new AppError("Google Sign-In is not configured.", 503);
  }

  let ticket;
  try {
    ticket = await getClient().verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_OAUTH_CLIENT_ID,
    });
  } catch (error) {
    throw new AppError("Invalid or expired Google credential.", 401);
  }

  const payload = ticket.getPayload();
  if (!payload?.email_verified) {
    throw new AppError("Your Google account's email is not verified.", 401);
  }

  return {
    email: payload.email,
    name: payload.name || payload.email,
    googleId: payload.sub,
    hostedDomain: payload.hd || null,
  };
}

module.exports = { verifyGoogleToken };
