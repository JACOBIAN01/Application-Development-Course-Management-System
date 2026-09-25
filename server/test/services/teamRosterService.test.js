const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const Campus = require("../../src/models/Campus");
const User = require("../../src/models/User");
const Project = require("../../src/models/Project");
const Team = require("../../src/models/Team");
const Settings = require("../../src/models/Settings");
const { ROLES, PROJECT_TYPES, MAJOR_PROJECT_MODES } = require("../../src/constants");
const { resolveTeamSizeRange, syncOneRow } = require("../../src/services/teamRosterService");

describe("resolveTeamSizeRange", () => {
  it("collapses to teamSize on both ends when no override is set", () => {
    expect(resolveTeamSizeRange({ teamSize: 3, minTeamSize: null, maxTeamSize: null })).toEqual({
      min: 3,
      max: 3,
    });
  });

  it("uses the configured min/max when set", () => {
    expect(resolveTeamSizeRange({ teamSize: 3, minTeamSize: 2, maxTeamSize: 3 })).toEqual({
      min: 2,
      max: 3,
    });
  });

  it("defensively normalizes an inverted stored range", () => {
    expect(resolveTeamSizeRange({ teamSize: 2, minTeamSize: 3, maxTeamSize: 2 })).toEqual({
      min: 2,
      max: 3,
    });
  });
});

describe("syncOneRow", () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(mongoServer.getUri());
  });

  afterEach(async () => {
    await Promise.all([
      Team.deleteMany({}),
      Project.deleteMany({}),
      User.deleteMany({}),
      Settings.deleteMany({}),
      Campus.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  function buildRow(groupName, members) {
    const row = new Array(10).fill("");
    row[0] = groupName;
    const nameIdx = [1, 4, 7];
    const urnIdx = [2, 5, 8];
    members.forEach((member, i) => {
      row[nameIdx[i]] = member.name;
      row[urnIdx[i]] = member.urn;
    });
    return row;
  }

  async function seedCampusWithStudents(memberCount, teamConfigOverride) {
    const campus = await Campus.create({ name: "ADYPU", emailDomain: "adypu.edu.in" });

    const settingsUpdate = {
      defaultMajorProjectMode: MAJOR_PROJECT_MODES.INDIVIDUAL,
      majorProjectTeamConfig: new Map([
        [
          String(campus._id),
          { mode: MAJOR_PROJECT_MODES.GROUP, teamSize: 3, ...teamConfigOverride },
        ],
      ]),
    };
    await Settings.create(settingsUpdate);

    const members = [];
    for (let i = 0; i < memberCount; i += 1) {
      const urn = `E25B0${i}0001`;
      const user = await User.create({
        name: `Student ${i}`,
        email: `student${i}@adypu.edu.in`,
        role: ROLES.STUDENT,
        urn,
        campus: campus._id,
      });
      await Project.create({ student: user._id, type: PROJECT_TYPES.MAJOR_PROJECT });
      members.push({ name: user.name, urn });
    }

    return { campus, members };
  }

  it("rejects a row whose member count doesn't match teamSize when no override is set (regression guard)", async () => {
    const { members } = await seedCampusWithStudents(2, {});
    const row = buildRow("Group X", members);

    await expect(
      syncOneRow({ row, rowNumber: 2, groupName: "Group X", rubric: [], finalMarksColumn: 11 })
    ).rejects.toThrow("requires teams of 3, but this row has 2.");
  });

  it("accepts a 2-member row when the campus has minTeamSize 2 / maxTeamSize 3", async () => {
    const { members } = await seedCampusWithStudents(2, { minTeamSize: 2, maxTeamSize: 3 });
    const row = buildRow("Group X", members);

    const outcome = await syncOneRow({
      row,
      rowNumber: 2,
      groupName: "Group X",
      rubric: [],
      finalMarksColumn: 11,
    });

    expect(outcome).toBe("created");
    const team = await Team.findOne({ groupName: "Group X" });
    expect(team.members).toHaveLength(2);
  });

  it("still rejects a below-minimum row when the campus has minTeamSize 2 / maxTeamSize 3", async () => {
    const { members } = await seedCampusWithStudents(1, { minTeamSize: 2, maxTeamSize: 3 });
    const row = buildRow("Group X", members);

    await expect(
      syncOneRow({ row, rowNumber: 2, groupName: "Group X", rubric: [], finalMarksColumn: 11 })
    ).rejects.toThrow("requires teams of between 2 and 3, but this row has 1.");
  });
});
