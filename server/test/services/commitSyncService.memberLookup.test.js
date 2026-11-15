const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Project = require("../../src/models/Project");
const Commit = require("../../src/models/Commit");
const { PROJECT_TYPES } = require("../../src/constants");

jest.mock("../../src/services/githubService", () => ({
  listCommitsSince: jest.fn(),
  getCommitDetail: jest.fn(async () => ({ stats: { additions: 1, deletions: 0 }, files: [] })),
}));

const githubService = require("../../src/services/githubService");
const { syncProjectCommits } = require("../../src/services/commitSyncService");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Commit.init();
});

afterEach(async () => {
  await Project.deleteMany({});
  await Commit.deleteMany({});
  jest.clearAllMocks();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

const id = () => new mongoose.Types.ObjectId();

const githubCommit = (sha, login) => ({
  sha,
  html_url: `https://github.com/o/r/commit/${sha}`,
  author: login ? { login } : null,
  commit: { message: "msg", author: { name: "n", email: "e@x.com", date: "2026-11-11T06:33:15Z" } },
});

test("credits a commit to the team member whose stored username differs only in letter case", async () => {
  const owner = id();
  const member = id();
  const project = await Project.create({
    student: owner,
    type: PROJECT_TYPES.MAJOR_PROJECT,
    repository: { url: "https://github.com/o/r", owner: "o", name: "r", submittedAt: new Date() },
  });
  githubService.listCommitsSince.mockResolvedValue([githubCommit("a1", "Shubhansh28"), githubCommit("b2", null)]);

  await syncProjectCommits(project, { memberLookup: new Map([["shubhansh28", member]]) });

  const commits = await Commit.find({ project: project._id }).lean();
  const bySha = Object.fromEntries(commits.map((c) => [c.sha, String(c.student)]));
  expect(bySha.a1).toBe(String(member));
  // Unmatched commits still fall back to the project owner.
  expect(bySha.b2).toBe(String(owner));
});

test("creditTeamCommits moves already-captured commits to a member who saved their username later", async () => {
  const { creditTeamCommits } = require("../../src/services/commitSyncService");
  const owner = id();
  const member = id();
  const projectId = id();
  const base = { project: projectId, student: owner, message: "m", committedAt: new Date(), url: "u" };
  await Commit.create([
    { ...base, sha: "a1", author: { name: "n", login: "Faizan-902" } },
    { ...base, sha: "b2", author: { name: "n", login: "someone-else" } },
    { ...base, sha: "c3", author: { name: "n", login: null } },
  ]);
  const team = {
    primaryProject: projectId,
    members: [
      { student: owner, githubUsername: null },
      { student: member, githubUsername: "faizan-902" },
    ],
  };

  expect(await creditTeamCommits(team)).toBe(1);
  expect(await creditTeamCommits(team)).toBe(0);

  const commits = await Commit.find({ project: projectId }).lean();
  const bySha = Object.fromEntries(commits.map((c) => [c.sha, c]));
  expect(String(bySha.a1.student)).toBe(String(member));
  expect(String(bySha.b2.student)).toBe(String(owner));
  expect(String(bySha.c3.student)).toBe(String(owner));
  // Only the credit moves - the captured commit data is untouched.
  expect(bySha.a1.author.login).toBe("Faizan-902");
  expect(bySha.a1.message).toBe("m");
});
