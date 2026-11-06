const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Project = require("../../src/models/Project");
const { PROJECT_TYPES, PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS } = require("../../src/constants");

jest.mock("../../src/services/problemStatementService", () => ({
  ...jest.requireActual("../../src/services/problemStatementService"),
  findBySheetId: jest.fn(async (sheetId) => ({ sheetId, title: `Title ${sheetId}`, description: "d", status: "Not Chosen" })),
  markChosen: jest.fn(async () => {}),
  releaseChosen: jest.fn(async () => {}),
}));
jest.mock("../../src/services/campusService", () => ({
  getCampusNameById: jest.fn(async () => "Campus A"),
}));

const problemStatementService = require("../../src/services/problemStatementService");
const { selectProblemStatement } = require("../../src/services/projectService");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Project.init();
});

afterEach(async () => {
  await Project.deleteMany({});
  jest.clearAllMocks();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

const id = () => new mongoose.Types.ObjectId();
const makeStudent = (campus = id()) => ({ _id: id(), name: "Riya", campus, urn: "E1" });
const makeProject = (student) => Project.create({ student: student._id, type: PROJECT_TYPES.MAJOR_PROJECT });

describe("selectProblemStatement - unlimited changes with cooldown", () => {
  it("records who selected and when in the history log", async () => {
    const student = makeStudent();
    const project = await makeProject(student);

    const { project: saved } = await selectProblemStatement(project, "PS-1", student);

    expect(saved.problemStatement.changedAt).toBeNull();
    expect(saved.problemStatement.history).toHaveLength(1);
    expect(saved.problemStatement.history[0]).toMatchObject({
      sheetId: "PS-1",
      selectedByName: "Riya",
    });
  });

  it("rejects a change within the cooldown with 429", async () => {
    const student = makeStudent();
    const project = await makeProject(student);
    await selectProblemStatement(project, "PS-1", student);

    await expect(selectProblemStatement(project, "PS-2", student)).rejects.toMatchObject({ statusCode: 429 });
    expect(project.problemStatement.sheetId).toBe("PS-1");
  });

  it("allows repeated changes after the cooldown, releasing the old row and logging each", async () => {
    const student = makeStudent();
    const project = await makeProject(student);
    await selectProblemStatement(project, "PS-1", student);

    for (const sheetId of ["PS-2", "PS-3", "PS-4"]) {
      project.problemStatement.selectedAt = new Date(Date.now() - PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS - 1000);
      await selectProblemStatement(project, sheetId, student);
    }

    const saved = await Project.findById(project._id);
    expect(saved.problemStatement.sheetId).toBe("PS-4");
    expect(saved.problemStatement.changedAt).not.toBeNull();
    expect(saved.problemStatement.history.map((h) => h.sheetId)).toEqual(["PS-1", "PS-2", "PS-3", "PS-4"]);
    expect(problemStatementService.releaseChosen).toHaveBeenCalledTimes(3);
  });

  it("rejects re-selecting the current statement with 400", async () => {
    const student = makeStudent();
    const project = await makeProject(student);
    await selectProblemStatement(project, "PS-1", student);
    project.problemStatement.selectedAt = new Date(Date.now() - PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS - 1000);

    await expect(selectProblemStatement(project, "PS-1", student)).rejects.toMatchObject({ statusCode: 400 });
  });

  it("rejects a statement already held in the same campus with 409 and keeps the current one", async () => {
    const campus = id();
    const [a, b] = [makeStudent(campus), makeStudent(campus)];
    const [projectA, projectB] = [await makeProject(a), await makeProject(b)];
    await selectProblemStatement(projectA, "PS-1", a);
    await selectProblemStatement(projectB, "PS-2", b);
    projectB.problemStatement.selectedAt = new Date(Date.now() - PROBLEM_STATEMENT_CHANGE_COOLDOWN_MS - 1000);

    await expect(selectProblemStatement(projectB, "PS-1", b)).rejects.toMatchObject({ statusCode: 409 });
    expect((await Project.findById(projectB._id)).problemStatement.sheetId).toBe("PS-2");
  });
});
