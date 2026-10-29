const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const Campus = require("../../src/models/Campus");
const User = require("../../src/models/User");
const Project = require("../../src/models/Project");
const Team = require("../../src/models/Team");
const Commit = require("../../src/models/Commit");
const CapstoneMark = require("../../src/models/CapstoneMark");
const { ROLES, PROJECT_TYPES, MARK_SUBJECTS } = require("../../src/constants");

jest.mock("../../src/services/googleSheetsClient", () => ({
  readRange: jest.fn().mockResolvedValue([]),
  updateRange: jest.fn().mockResolvedValue(undefined),
  clearRange: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../../src/services/marksPortalService", () => ({
  updateRepositoryLink: jest.fn().mockResolvedValue(undefined),
  clearRepositoryLink: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("../../src/services/capstoneMarkService", () => ({
  refreshTeamSheetRows: jest.fn().mockResolvedValue(undefined),
}));

const { swapMembers } = require("../../src/services/teamSwapService");

describe("swapMembers", () => {
  let mongoServer;
  let campus;
  let users;
  let projects;
  let team1;
  let team2;

  beforeAll(async () => {
    mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([Campus, User, Project, Team, Commit, CapstoneMark].map((model) => model.deleteMany({})));
    campus = await Campus.create({ name: "ADYPU", emailDomain: "adypu.edu.in" });

    // team1: M, V, ANISHA (ANISHA is primary, owns repo + PS). team2: S, O, PALAK.
    users = {};
    projects = {};
    for (const key of ["M", "V", "ANISHA", "S", "O", "PALAK"]) {
      users[key] = await User.create({
        name: key,
        email: `${key.toLowerCase()}@adypu.edu.in`,
        role: ROLES.STUDENT,
        urn: `E25${key}`,
        campus: campus._id,
      });
      projects[key] = await Project.create({ student: users[key]._id, type: PROJECT_TYPES.MAJOR_PROJECT });
    }

    const make = async (groupName, keys, primaryKey) => {
      const team = await Team.create({
        groupName,
        campus: campus._id,
        members: keys.map((key) => ({ student: users[key]._id, githubUsername: `gh-${key}` })),
        primaryProject: projects[primaryKey]._id,
      });
      await Project.updateMany({ student: { $in: keys.map((key) => users[key]._id) }, type: PROJECT_TYPES.MAJOR_PROJECT }, { team: team._id });
      return team;
    };
    team1 = await make("Team 1", ["M", "V", "ANISHA"], "ANISHA");
    team2 = await make("Team 2", ["S", "O", "PALAK"], "S");

    await Project.updateOne(
      { _id: projects.ANISHA._id },
      {
        "repository.url": "https://github.com/x/t1",
        "problemStatement.sheetId": "PS1",
        "problemStatement.campus": campus._id,
        "problemStatement.selectedBy": users.ANISHA._id,
      }
    );
    await Commit.create({
      project: projects.ANISHA._id,
      student: users.ANISHA._id,
      sha: "abc",
      message: "m",
      author: { name: "a" },
      url: "https://github.com/x/t1/commit/abc",
      committedAt: new Date(),
    });
    await CapstoneMark.create({ team: team1._id, student: users.ANISHA._id, subject: MARK_SUBJECTS.ASD });
    await CapstoneMark.create({ team: team2._id, student: users.PALAK._id, subject: MARK_SUBJECTS.ASD });
  });

  const swap = (overrides = {}) =>
    swapMembers({ teamA: "Team 1", studentA: "E25ANISHA", teamB: "Team 2", studentB: "E25PALAK", ...overrides });

  it("swaps members in place, preserving GitHub usernames", async () => {
    await swap();
    const [t1, t2] = await Promise.all([Team.findById(team1._id), Team.findById(team2._id)]);
    expect(t1.members.map((m) => String(m.student))).toEqual([users.M, users.V, users.PALAK].map((u) => String(u._id)));
    expect(t2.members.map((m) => String(m.student))).toEqual([users.S, users.O, users.ANISHA].map((u) => String(u._id)));
    expect(t1.members[2].githubUsername).toBe("gh-PALAK");
    expect(t2.members[2].githubUsername).toBe("gh-ANISHA");
  });

  it("updates Project.team and re-keys capstone marks", async () => {
    await swap();
    expect(String((await Project.findById(projects.ANISHA._id)).team)).toBe(String(team2._id));
    expect(String((await Project.findById(projects.PALAK._id)).team)).toBe(String(team1._id));
    expect(String((await CapstoneMark.findOne({ student: users.ANISHA._id })).team)).toBe(String(team2._id));
    expect(String((await CapstoneMark.findOne({ student: users.PALAK._id })).team)).toBe(String(team1._id));
  });

  it("re-homes the shared repo, problem statement and commits when a mover was primary", async () => {
    await swap();
    const t1 = await Team.findById(team1._id);
    expect(String(t1.primaryProject)).toBe(String(projects.M._id));

    const inheritor = await Project.findById(projects.M._id);
    expect(inheritor.repository.url).toBe("https://github.com/x/t1");
    expect(inheritor.problemStatement.sheetId).toBe("PS1");
    expect(String(inheritor.problemStatement.selectedBy)).toBe(String(users.M._id));

    const donor = await Project.findById(projects.ANISHA._id);
    expect(donor.repository.url).toBeNull();
    expect(donor.problemStatement.sheetId).toBeNull();

    const commit = await Commit.findOne({ sha: "abc" });
    expect(String(commit.project)).toBe(String(projects.M._id));
    expect(String(commit.student)).toBe(String(users.ANISHA._id));
  });

  it("makes no changes on a dry run", async () => {
    const { plan } = await swap({ dryRun: true });
    expect(plan.length).toBeGreaterThan(0);
    const t1 = await Team.findById(team1._id);
    expect(String(t1.members[2].student)).toBe(String(users.ANISHA._id));
  });

  it("rejects a student who is not in the stated team", async () => {
    await expect(swap({ studentA: "E25PALAK" })).rejects.toThrow(/not a member/);
  });

  it("rejects teams from different campuses", async () => {
    const other = await Campus.create({ name: "RU", emailDomain: "ru.edu.in" });
    await Team.updateOne({ _id: team2._id }, { campus: other._id });
    await expect(swap()).rejects.toThrow(/different campuses/);
  });
});
