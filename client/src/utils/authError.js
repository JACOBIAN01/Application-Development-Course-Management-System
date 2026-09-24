export const COOKIE_BLOCKED_MESSAGE =
  "Your browser appears to be blocking a required cookie. Try allowing cookies for this site (or use a different browser), then try again.";

// The backend returns this exact message only when no auth cookie reached
// the server at all (server/src/middleware/auth.js) - almost always a
// browser blocking the cross-site auth cookie rather than a genuinely
// expired session, which gets a different message ("Invalid or expired
// session.").
export function isMissingAuthCookie(message) {
  return message === "Authentication required.";
}
