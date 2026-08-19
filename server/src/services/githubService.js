const AppError = require("../utils/AppError");

const GITHUB_API_URL = process.env.GITHUB_API_URL || "https://api.github.com";
const REQUEST_TIMEOUT_MS = 8000;

const REPO_URL_PATTERN = /^https:\/\/github\.com\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

function parseRepositoryUrl(url) {
  const match = typeof url === "string" ? url.trim().match(REPO_URL_PATTERN) : null;

  if (!match) {
    throw new AppError("Enter a valid GitHub repository URL, e.g. https://github.com/owner/repo.", 400);
  }

  const [, owner, name] = match;
  return { owner, name, url: `https://github.com/${owner}/${name}` };
}

// Confirms the repository actually exists and is accessible - a
// syntactically valid URL doesn't mean a real repository exists there.
async function verifyRepository(owner, name) {
  let response;
  try {
    response = await fetch(`${GITHUB_API_URL}/repos/${owner}/${name}`, {
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AppError("Unable to reach GitHub right now. Please try again.", 502);
  }

  if (response.status === 404) {
    throw new AppError("Repository not found. Check the URL and that it's public.", 404);
  }
  if (!response.ok) {
    throw new AppError("Unable to verify this repository right now. Please try again.", 502);
  }

  return response.json();
}

module.exports = { parseRepositoryUrl, verifyRepository };
