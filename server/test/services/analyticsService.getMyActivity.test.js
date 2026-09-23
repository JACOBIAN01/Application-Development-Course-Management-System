const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Commit = require("../../src/models/Commit");
const Project = require("../../src/models/Project");
const { PROJECT_TYPES } = require("../../src/constants");
const { getMyActivity } = require("../../src/services/analyticsService");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await Commit.deleteMany({});
  await Project.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

function daysAgo(n) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - n);
  return date;
}

async function makeCommit(studentId, projectId, committedAt, overrides = {}) {
  await Commit.create({
    project: projectId,
    student: studentId,
    sha: new mongoose.Types.ObjectId().toString(),
    message: "test commit",
    author: { name: "Student" },
    committedAt,
    url: "https://github.com/example/repo/commit/abc",
    additions: 1,
    deletions: 1,
    filesChanged: 1,
    ...overrides,
  });
}

describe("analyticsService.getMyActivity", () => {
  it("returns an empty, zero-streak result for a student with no commits", async () => {
    const studentId = new mongoose.Types.ObjectId();

    const activity = await getMyActivity(studentId);

    expect(activity).toEqual({ weeks: [], currentStreak: 0, longestStreak: 0 });
  });

  it("groups commits by week and sums additions/deletions/filesChanged", async () => {
    const studentId = new mongoose.Types.ObjectId();
    const project = await Project.create({ student: studentId, type: PROJECT_TYPES.MINOR_PROJECT_1 });

    await makeCommit(studentId, project._id, daysAgo(10), { additions: 5, deletions: 2, filesChanged: 1 });
    await makeCommit(studentId, project._id, daysAgo(9), { additions: 3, deletions: 1, filesChanged: 2 });
    await makeCommit(studentId, project._id, daysAgo(2), { additions: 10, deletions: 0, filesChanged: 3 });

    const activity = await getMyActivity(studentId);

    expect(activity.weeks).toHaveLength(2);
    const [firstWeek, secondWeek] = activity.weeks;
    expect(firstWeek.commitCount).toBe(2);
    expect(firstWeek.additions).toBe(8);
    expect(firstWeek.deletions).toBe(3);
    expect(firstWeek.filesChanged).toBe(3);
    expect(secondWeek.commitCount).toBe(1);
    expect(secondWeek.additions).toBe(10);
  });

  it("only counts a student's own commits, not another student's", async () => {
    const studentId = new mongoose.Types.ObjectId();
    const otherStudentId = new mongoose.Types.ObjectId();
    const project = await Project.create({ student: studentId, type: PROJECT_TYPES.MINOR_PROJECT_1 });

    await makeCommit(studentId, project._id, daysAgo(1));
    await makeCommit(otherStudentId, project._id, daysAgo(1));

    const activity = await getMyActivity(studentId);

    const totalCommits = activity.weeks.reduce((sum, week) => sum + week.commitCount, 0);
    expect(totalCommits).toBe(1);
  });

  it("computes current and longest streaks from distinct commit days", async () => {
    const studentId = new mongoose.Types.ObjectId();
    const project = await Project.create({ student: studentId, type: PROJECT_TYPES.MINOR_PROJECT_1 });

    // A 4-day streak far in the past (broken), then a 2-day streak ending today.
    await makeCommit(studentId, project._id, daysAgo(20));
    await makeCommit(studentId, project._id, daysAgo(19));
    await makeCommit(studentId, project._id, daysAgo(18));
    await makeCommit(studentId, project._id, daysAgo(17));
    await makeCommit(studentId, project._id, daysAgo(1));
    await makeCommit(studentId, project._id, daysAgo(0));

    const activity = await getMyActivity(studentId);

    expect(activity.longestStreak).toBe(4);
    expect(activity.currentStreak).toBe(2);
  });

  it("reports a currentStreak of 0 once the most recent commit is more than a day old", async () => {
    const studentId = new mongoose.Types.ObjectId();
    const project = await Project.create({ student: studentId, type: PROJECT_TYPES.MINOR_PROJECT_1 });

    await makeCommit(studentId, project._id, daysAgo(5));
    await makeCommit(studentId, project._id, daysAgo(4));

    const activity = await getMyActivity(studentId);

    expect(activity.longestStreak).toBe(2);
    expect(activity.currentStreak).toBe(0);
  });
});
