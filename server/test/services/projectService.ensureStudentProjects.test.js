const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const Project = require("../../src/models/Project");
const { PROJECT_TYPES } = require("../../src/constants");
const { ensureStudentProjects } = require("../../src/services/projectService");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Project.init();
});

afterEach(async () => {
  await Project.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe("ensureStudentProjects", () => {
  it("creates exactly one project per type for a new student", async () => {
    const studentId = new mongoose.Types.ObjectId();

    await ensureStudentProjects(studentId);

    const projects = await Project.find({ student: studentId });
    expect(projects).toHaveLength(Object.values(PROJECT_TYPES).length);
    expect(new Set(projects.map((p) => p.type))).toEqual(new Set(Object.values(PROJECT_TYPES)));
  });

  it("is safe to call again once all slots already exist", async () => {
    const studentId = new mongoose.Types.ObjectId();

    await ensureStudentProjects(studentId);
    await ensureStudentProjects(studentId);

    const projects = await Project.find({ student: studentId });
    expect(projects).toHaveLength(Object.values(PROJECT_TYPES).length);
  });

  it("does not throw or create duplicates when called concurrently for a brand-new student", async () => {
    const studentId = new mongoose.Types.ObjectId();

    // Reproduces the race from two near-simultaneous requests (e.g. a
    // double-fetch right after login, or a student and a teacher loading
    // the same student's projects at the same time) - before the fix,
    // this reliably threw an uncaught duplicate-key error.
    await expect(
      Promise.all([
        ensureStudentProjects(studentId),
        ensureStudentProjects(studentId),
        ensureStudentProjects(studentId),
      ])
    ).resolves.toBeDefined();

    const projects = await Project.find({ student: studentId });
    expect(projects).toHaveLength(Object.values(PROJECT_TYPES).length);
    expect(new Set(projects.map((p) => p.type))).toEqual(new Set(Object.values(PROJECT_TYPES)));
  });
});
