const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const User = require("../../src/models/User");
const Project = require("../../src/models/Project");
const { ROLES } = require("../../src/constants");
const { register } = require("../../src/controllers/authController");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  process.env.JWT_SECRET = "a".repeat(32);
});

afterEach(async () => {
  await User.deleteMany({});
  await Project.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

function fakeRes() {
  const res = {};
  res.statusCode = 200;
  res.status = jest.fn((code) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((body) => {
    res.body = body;
    return res;
  });
  res.cookie = jest.fn();
  return res;
}

// Regression guard for the fixed vulnerability: password self-registration
// must never grant an elevated role, regardless of what email domain is
// typed - only Google Sign-In (a Google-verified email) can create a
// Teacher account now.
describe("authController.register", () => {
  it("creates a STUDENT account even for an @newtonschool.co email", async () => {
    const req = {
      body: {
        name: "Would-Be Instructor",
        email: "attacker@newtonschool.co",
        password: "password123",
        urn: "ATTACK001",
      },
    };
    const res = fakeRes();
    const next = jest.fn();

    await register(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.body.user.role).toBe(ROLES.STUDENT);

    const stored = await User.findOne({ email: "attacker@newtonschool.co" });
    expect(stored.role).toBe(ROLES.STUDENT);
  });

  it("still requires a URN for every password registration", async () => {
    const req = {
      body: {
        name: "No URN",
        email: "no-urn@example.com",
        password: "password123",
        urn: "",
      },
    };
    const res = fakeRes();
    const next = jest.fn();

    await register(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });
});
