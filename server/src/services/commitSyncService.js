const Commit = require("../models/Commit");
const githubService = require("./githubService");
const escapeRegExp = require("../utils/escapeRegExp");

const MAX_FILES = 30;
const MAX_PATCH_LENGTH = 20000; // roughly a few hundred lines

function isValidCommitEntry(entry) {
  return Boolean(
    entry &&
      typeof entry.sha === "string" &&
      entry.commit &&
      typeof entry.commit.message === "string" &&
      entry.commit.author &&
      typeof entry.commit.author.name === "string" &&
      typeof entry.commit.author.date === "string" &&
      typeof entry.html_url === "string"
  );
}

async function insertNewCommits(docs) {
  if (docs.length === 0) {
    return;
  }

  try {
    await Commit.insertMany(docs, { ordered: false });
  } catch (error) {
    // ordered:false keeps inserting past individual failures, then throws a
    // summary. If every failure is a duplicate key (project+sha already
    // captured), the sync is still a success - only genuinely new commits
    // needed to land, and they did.
    const writeErrors = error.writeErrors || [];
    const allDuplicates = writeErrors.length > 0 && writeErrors.every((e) => e.code === 11000);
    if (!allDuplicates) {
      throw error;
    }
  }
}

// Safe to re-run at any time: the existing-SHA check plus the DB's own
// unique index both guard against ever creating a duplicate commit
// record. Deliberately fetches the repository's FULL commit history on
// every run rather than narrowing by `since: project.lastSyncedAt` -
// GitHub's `since` filters by each commit's own author date, not by when
// it was pushed, so a commit authored before a sync ran but pushed after
// it would be silently and permanently excluded by every future
// incremental sync (the cursor would already be past that commit's
// date). Confirmed live: a real project was missing 11 commits this way.
// Fetching everything and relying purely on the SHA dedup below is the
// only way to guarantee nothing authored-but-pushed-late is ever lost.
//
// `memberLookup` (optional): a `Map<githubLogin, studentId>`, passed by
// syncScheduler for a teamed project's shared repository. GitHub's commit
// list includes a resolved `author.login` (the actual GitHub account)
// distinct from `commit.author` (free-text git name/email) - when it
// matches a team member, that commit is credited to them instead of
// always `project.student`. Omitted entirely for an individual project,
// which is byte-identical to today's behavior.
async function syncProjectCommits(project, { memberLookup } = {}) {
  const { owner, name } = project.repository;
  // GitHub logins are case-insensitive, but the API returns the account's
  // canonical casing, which often differs from what a student typed.
  const membersByLogin = new Map([...(memberLookup || [])].map(([login, studentId]) => [login.toLowerCase(), studentId]));

  try {
    const rawCommits = await githubService.listCommitsSince(owner, name);
    const validCommits = rawCommits.filter(isValidCommitEntry);

    const shas = validCommits.map((c) => c.sha);
    const existing = await Commit.find({ project: project._id, sha: { $in: shas } }).select("sha");
    const existingShas = new Set(existing.map((c) => c.sha));
    const newCommits = validCommits.filter((c) => !existingShas.has(c.sha));

    const docs = [];
    for (const entry of newCommits) {
      let additions = 0;
      let deletions = 0;
      let filesChanged = 0;

      try {
        const detail = await githubService.getCommitDetail(owner, name, entry.sha);
        additions = detail.stats?.additions || 0;
        deletions = detail.stats?.deletions || 0;
        filesChanged = Array.isArray(detail.files) ? detail.files.length : 0;
      } catch (error) {
        // Keep the commit with lightweight data rather than dropping it
        // entirely just because the detail call failed for this one SHA.
        console.error(`Failed to fetch detail for commit ${entry.sha}:`, error.message);
      }

      const login = entry.author?.login || null;
      const matchedStudentId = login ? membersByLogin.get(login.toLowerCase()) : null;

      docs.push({
        project: project._id,
        student: matchedStudentId || project.student,
        sha: entry.sha,
        message: entry.commit.message,
        author: {
          name: entry.commit.author.name,
          email: entry.commit.author.email || null,
          login,
        },
        committedAt: new Date(entry.commit.author.date),
        url: entry.html_url,
        filesChanged,
        additions,
        deletions,
      });
    }

    await insertNewCommits(docs);

    project.lastSyncedAt = new Date();
    project.lastSyncStatus = "ok";
    project.lastSyncError = null;
    await project.save();

    return { synced: docs.length };
  } catch (error) {
    project.lastSyncStatus = "error";
    project.lastSyncError = error.message;
    await project.save();
    throw error;
  }
}

// Credit is assigned at capture time, so a member who saves their GitHub
// username after their commits were captured would otherwise stay credited
// to the primary project's owner forever. Re-points only the `student`
// credit on the team's commits; the captured commit data itself (SHA,
// message, author, date, diffs) is never touched. Safe to re-run.
async function creditTeamCommits(team) {
  if (!team?.primaryProject) {
    return 0;
  }

  let updated = 0;
  for (const member of team.members) {
    if (!member.githubUsername) {
      continue;
    }
    const studentId = member.student?._id || member.student;
    const result = await Commit.updateMany(
      {
        project: team.primaryProject,
        "author.login": { $regex: new RegExp(`^${escapeRegExp(member.githubUsername)}$`, "i") },
        student: { $ne: studentId },
      },
      { $set: { student: studentId } }
    );
    updated += result.modifiedCount;
  }
  return updated;
}

function truncatePatch(patch) {
  if (!patch) {
    return null;
  }
  if (patch.length <= MAX_PATCH_LENGTH) {
    return patch;
  }
  return `${patch.slice(0, MAX_PATCH_LENGTH)}\n\n... (diff truncated)`;
}

// Fetches and permanently caches this commit's per-file diffs, if not
// already cached. Once captured, the diff becomes part of the immutable
// historical record - it survives even if the GitHub repo is later
// force-pushed or deleted. A fetch failure leaves detailFetchedAt null so
// a later request can retry, rather than failing the caller's request.
async function hydrateCommitDetail(commit, repository) {
  if (commit.detailFetchedAt) {
    return commit;
  }

  try {
    const detail = await githubService.getCommitDetail(repository.owner, repository.name, commit.sha);
    const files = (detail.files || []).slice(0, MAX_FILES).map((file) => ({
      filename: file.filename,
      status: file.status || null,
      additions: file.additions || 0,
      deletions: file.deletions || 0,
      patch: truncatePatch(file.patch || null),
    }));

    commit.files = files;
    commit.detailFetchedAt = new Date();
    await commit.save();
  } catch (error) {
    console.error(`Failed to fetch file diffs for commit ${commit.sha}:`, error.message);
  }

  return commit;
}

module.exports = { syncProjectCommits, hydrateCommitDetail, creditTeamCommits };
