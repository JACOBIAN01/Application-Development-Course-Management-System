const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../../src/models/User");
const { ROLES } = require("../../src/constants");
const { removeTeacher } = require("../../src/services/userService");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await User.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

async function makeUser(role, overrides = {}) {
  return User.create({
    name: "Test User",
    email: `${new mongoose.Types.ObjectId().toString()}@example.test`,
    passwordHash: "hashed",
    role,
    ...overrides,
  });
}

describe("userService.removeTeacher", () => {
  it("removes a teacher account", async () => {
    const admin = await makeUser(ROLES.ADMIN);
    const teacher = await makeUser(ROLES.TEACHER);

    await removeTeacher(admin, teacher._id.toString());

    const found = await User.findById(teacher._id);
    expect(found).toBeNull();
  });

  it("404s when the target is a student, not a teacher", async () => {
    const admin = await makeUser(ROLES.ADMIN);
    const student = await makeUser(ROLES.STUDENT, { urn: "STU001" });

    await expect(removeTeacher(admin, student._id.toString())).rejects.toMatchObject({
      statusCode: 404,
    });

    const found = await User.findById(student._id);
    expect(found).not.toBeNull();
  });

  it("404s when the target is an admin, not a teacher", async () => {
    const admin = await makeUser(ROLES.ADMIN);
    const otherAdmin = await makeUser(ROLES.ADMIN);

    await expect(removeTeacher(admin, otherAdmin._id.toString())).rejects.toMatchObject({
      statusCode: 404,
    });

    const found = await User.findById(otherAdmin._id);
    expect(found).not.toBeNull();
  });

  it("404s for a nonexistent id", async () => {
    const admin = await makeUser(ROLES.ADMIN);
    const nonexistentId = new mongoose.Types.ObjectId().toString();

    await expect(removeTeacher(admin, nonexistentId)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("400s when an admin targets their own id", async () => {
    const admin = await makeUser(ROLES.ADMIN);

    await expect(removeTeacher(admin, admin._id.toString())).rejects.toMatchObject({ statusCode: 400 });

    const found = await User.findById(admin._id);
    expect(found).not.toBeNull();
  });
});
