const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Team = require("../../src/models/Team");
const Project = require("../../src/models/Project");
const { PROJECT_TYPES, TEAM_STATUSES } = require("../../src/constants");

jest.mock("../../src/services/projectService", () => ({
  ...jest.requireActual("../../src/services/projectService"),
  selectProblemStatement: jest.fn(async (project) => ({ project, commitCount: 0 })),
}));

const projectService = require("../../src/services/projectService");
const { selectTeamProblemStatement } = require("../../src/services/teamService");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await Promise.all([Team.deleteMany({}), Project.deleteMany({})]);
  projectService.selectProblemStatement.mockClear();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

const id = () => new mongoose.Types.ObjectId();

async function makeTeam(problemStatement = {}) {
  const [alice, bob, outsider] = [id(), id(), id()];
  const primary = await Project.create({ student: alice, type: PROJECT_TYPES.MAJOR_PROJECT, problemStatement });
  const team = await Team.create({
    campus: id(),
    status: TEAM_STATUSES.ACTIVE,
    members: [{ student: alice }, { student: bob }],
    primaryProject: primary._id,
  });
  return { team, primary, alice: { _id: alice }, bob: { _id: bob }, outsider: { _id: outsider } };
}

describe("teamService.selectTeamProblemStatement", () => {
  it("lets any member make the first pick, against the primary project", async () => {
    const { team, primary, bob } = await makeTeam();

    await selectTeamProblemStatement(team, "PS-1", bob);

    expect(projectService.selectProblemStatement).toHaveBeenCalledTimes(1);
    const [project, sheetId, actor] = projectService.selectProblemStatement.mock.calls[0];
    expect(String(project._id)).toBe(String(primary._id));
    expect(sheetId).toBe("PS-1");
    expect(actor).toBe(bob);
  });

  it("rejects a teammate changing a statement they did not pick", async () => {
    const { team, alice, bob } = await makeTeam({ sheetId: "PS-1", selectedBy: null });
    // selectedBy absent -> primary's owner (alice) is the selector.
    await expect(selectTeamProblemStatement(team, "PS-2", bob)).rejects.toMatchObject({ statusCode: 403 });
    await expect(selectTeamProblemStatement(team, "PS-2", alice)).resolves.toBeDefined();
  });

  it("only allows the recorded selector to change", async () => {
    const bobId = id();
    const { team, alice } = await makeTeam({ sheetId: "PS-1", selectedBy: bobId });
    await expect(selectTeamProblemStatement(team, "PS-2", alice)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("rejects non-members", async () => {
    const { team, outsider } = await makeTeam();
    await expect(selectTeamProblemStatement(team, "PS-1", outsider)).rejects.toMatchObject({ statusCode: 403 });
    expect(projectService.selectProblemStatement).not.toHaveBeenCalled();
  });
});
