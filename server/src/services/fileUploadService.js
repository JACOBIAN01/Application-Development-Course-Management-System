const crypto = require("crypto");
const { Readable } = require("stream");
const AppError = require("../utils/AppError");

// Executables (.dmg / .apk) are stored as assets on one release of a
// private GitHub repository, not in MongoDB: they're tens of MB each and
// quickly exhausted the database's storage quota. The backend stays the
// only way in - students and staff never see the repo, and every download
// still goes through the project's normal authorization.
//
// Low-level storage mechanics only - no project/business knowledge here.
// projectService owns the rules for which project type accepts what file.

const GITHUB_API_URL = process.env.GITHUB_API_URL || "https://api.github.com";
const GITHUB_UPLOADS_URL = "https://uploads.github.com";
const UPLOAD_TIMEOUT_MS = 120000;
const REQUEST_TIMEOUT_MS = 15000;

function getConfig() {
  const repo = process.env.GITHUB_BUILDS_REPO;
  const releaseId = process.env.GITHUB_BUILDS_RELEASE_ID;
  const token = process.env.GITHUB_BUILDS_TOKEN;
  if (!repo || !releaseId || !token) {
    console.error("Build storage is not configured (GITHUB_BUILDS_REPO / _RELEASE_ID / _TOKEN).");
    throw new AppError("File storage is unavailable right now. Please try again later.", 503);
  }
  return { repo, releaseId, token };
}

// Fetch with a timeout that only covers getting a response, so a slow
// client downloading a 50MB body isn't cut off midway.
async function githubFetch(url, { token, timeoutMs = REQUEST_TIMEOUT_MS, headers, ...options }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...headers },
      signal: controller.signal,
    });
  } catch (error) {
    console.error("Build storage request failed:", error.name);
    throw new AppError("Unable to reach file storage right now. Please try again.", 502);
  } finally {
    clearTimeout(timer);
  }
}

// GitHub rewrites asset names it doesn't like, and names must be unique
// within the release, so prefix a random id and keep only safe characters.
// The original filename stays on the project record for downloads.
function toAssetName(filename) {
  const safe = filename.replace(/[^A-Za-z0-9._-]/g, "_");
  return `${crypto.randomUUID()}-${safe}`;
}

// Returns the GitHub asset id to store on the project.
async function storeFile({ buffer, filename }) {
  if (!buffer || buffer.length === 0) {
    throw new AppError("The uploaded file is empty.", 400);
  }
  const { repo, releaseId, token } = getConfig();
  const name = encodeURIComponent(toAssetName(filename));
  const response = await githubFetch(
    `${GITHUB_UPLOADS_URL}/repos/${repo}/releases/${releaseId}/assets?name=${name}`,
    {
      token,
      method: "POST",
      timeoutMs: UPLOAD_TIMEOUT_MS,
      headers: { "Content-Type": "application/octet-stream", Accept: "application/vnd.github+json" },
      body: buffer,
    }
  );
  if (!response.ok) {
    console.error(`Build upload failed with GitHub status ${response.status}.`);
    throw new AppError("Unable to store the file right now. Please try again.", 502);
  }
  const asset = await response.json();
  if (!Number.isInteger(asset?.id) || asset.size !== buffer.length) {
    console.error("Build upload returned an unexpected response.");
    throw new AppError("Unable to store the file right now. Please try again.", 502);
  }
  return asset.id;
}

// Resolves to a readable stream of the file's bytes. GitHub answers with
// a redirect to a short-lived signed URL; fetch follows it and drops the
// Authorization header on the cross-origin hop.
async function openDownloadStream(assetId) {
  const { repo, token } = getConfig();
  const response = await githubFetch(`${GITHUB_API_URL}/repos/${repo}/releases/assets/${assetId}`, {
    token,
    headers: { Accept: "application/octet-stream" },
  });
  if (response.status === 404) {
    throw new AppError("The submitted file could not be found.", 404);
  }
  if (!response.ok || !response.body) {
    console.error(`Build download failed with GitHub status ${response.status}.`);
    throw new AppError("Unable to download the file.", 502);
  }
  return Readable.fromWeb(response.body);
}

async function deleteFile(assetId) {
  try {
    const { repo, token } = getConfig();
    const response = await githubFetch(`${GITHUB_API_URL}/repos/${repo}/releases/assets/${assetId}`, {
      token,
      method: "DELETE",
    });
    // 404: already gone - not worth failing the caller's operation over.
    if (!response.ok && response.status !== 404) {
      console.error(`Failed to delete build asset ${assetId}: GitHub status ${response.status}.`);
    }
  } catch (error) {
    console.error(`Failed to delete build asset ${assetId}:`, error.message);
  }
}

module.exports = { storeFile, openDownloadStream, deleteFile };
