const AppError = require("../utils/AppError");

const GITHUB_API_URL = process.env.GITHUB_API_URL || "https://api.github.com";
const REQUEST_TIMEOUT_MS = 8000;
const PER_PAGE = 100;

const REPO_URL_PATTERN = /^https:\/\/github\.com\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

function parseRepositoryUrl(url) {
  const match = typeof url === "string" ? url.trim().match(REPO_URL_PATTERN) : null;

  if (!match) {
    throw new AppError("Enter a valid GitHub repository URL, e.g. https://github.com/owner/repo.", 400);
  }

  const [, owner, name] = match;
  return { owner, name, url: `https://github.com/${owner}/${name}` };
}

async function githubRequest(path) {
  let response;
  try {
    response = await fetch(`${GITHUB_API_URL}${path}`, {
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AppError("Unable to reach GitHub right now. Please try again.", 502);
  }
  return response;
}

// Confirms the repository actually exists and is accessible - a
// syntactically valid URL doesn't mean a real repository exists there.
async function verifyRepository(owner, name) {
  const response = await githubRequest(`/repos/${owner}/${name}`);

  if (response.status === 404) {
    throw new AppError("Repository not found. Check the URL and that it's public.", 404);
  }
  if (!response.ok) {
    throw new AppError("Unable to verify this repository right now. Please try again.", 502);
  }

  return response.json();
}

function parseNextPageUrl(linkHeader) {
  if (!linkHeader) {
    return null;
  }
  const match = linkHeader.split(",").find((part) => part.includes('rel="next"'));
  if (!match) {
    return null;
  }
  const urlMatch = match.match(/<([^>]+)>/);
  return urlMatch ? urlMatch[1] : null;
}

// Fetches every commit since the given date (or full history if omitted),
// newest first, following pagination. `commitSyncService` always omits
// `since` (fetches full history every time) - see the comment on
// syncProjectCommits for why an incremental date cursor is unsafe here.
// The `since` param itself is kept since it's still generically correct
// and harmless to support.
async function listCommitsSince(owner, name, since) {
  const commits = [];
  const params = new URLSearchParams({ per_page: String(PER_PAGE) });
  if (since) {
    params.set("since", since.toISOString());
  }
  let path = `/repos/${owner}/${name}/commits?${params.toString()}`;

  while (path) {
    const response = await githubRequest(path.startsWith("http") ? path.replace(GITHUB_API_URL, "") : path);

    if (response.status === 409) {
      // Empty repository (no commits yet) - GitHub returns 409 for this.
      return [];
    }
    if (!response.ok) {
      throw new AppError("Unable to retrieve commits from GitHub right now. Please try again.", 502);
    }

    const page = await response.json();
    commits.push(...page);
    path = parseNextPageUrl(response.headers.get("link"));
  }

  return commits;
}

// Per-commit detail (stats/files) - the list endpoint doesn't include these.
async function getCommitDetail(owner, name, sha) {
  const response = await githubRequest(`/repos/${owner}/${name}/commits/${sha}`);
  if (!response.ok) {
    throw new AppError("Unable to retrieve commit details from GitHub right now.", 502);
  }
  return response.json();
}

// Read-only check shared by the individual and team repository "verify"
// endpoints: parses and verifies a candidate URL without persisting
// anything, so a caller can confirm accessibility (and that it's public)
// before committing to submitting or changing it.
async function verifyRepositoryUrl(url) {
  const { owner, name, url: canonicalUrl } = parseRepositoryUrl(url);
  const repo = await verifyRepository(owner, name);

  if (repo.private) {
    throw new AppError("This repository is private. It must be public.", 400);
  }

  return {
    url: canonicalUrl,
    owner,
    name,
    fullName: repo.full_name,
    description: repo.description || null,
    defaultBranch: repo.default_branch || null,
  };
}

// Confirms a GitHub username is real before it's accepted and mirrored
// into the Group Project MasterSheet - a typo just means that member's
// commits keep falling back to the team's primary submitter rather than
// silently misattributing history to the wrong person.
async function verifyGithubUser(username) {
  const response = await githubRequest(`/users/${encodeURIComponent(username)}`);

  if (response.status === 404) {
    throw new AppError("GitHub account not found.", 404);
  }
  if (!response.ok) {
    throw new AppError("Unable to verify this GitHub account right now. Please try again.", 502);
  }

  return response.json();
}

module.exports = {
  parseRepositoryUrl,
  verifyRepository,
  listCommitsSince,
  getCommitDetail,
  verifyRepositoryUrl,
  verifyGithubUser,
};
