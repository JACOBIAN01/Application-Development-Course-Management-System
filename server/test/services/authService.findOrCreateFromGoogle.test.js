const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const bcrypt = require("bcryptjs");
const User = require("../../src/models/User");
const Project = require("../../src/models/Project");
const { ROLES } = require("../../src/constants");
const { findOrCreateFromGoogle, authenticate } = require("../../src/services/authService");

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterEach(async () => {
  await User.deleteMany({});
  await Project.deleteMany({});
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe("authService.findOrCreateFromGoogle", () => {
  it("creates a STUDENT account for a personal Gmail address, no urn set", async () => {
    const user = await findOrCreateFromGoogle({
      email: "student@gmail.com",
      name: "A Student",
      googleId: "google-sub-1",
      hostedDomain: null,
    });

    expect(user.role).toBe(ROLES.STUDENT);
    expect(user.urn).toBeFalsy();
    expect(user.googleId).toBe("google-sub-1");
    expect(user.passwordHash).toBeFalsy();
  });

  it("creates a TEACHER account for a Google-verified @newtonschool.co email with matching hosted domain", async () => {
    const user = await findOrCreateFromGoogle({
      email: "staff@newtonschool.co",
      name: "Staff Member",
      googleId: "google-sub-2",
      hostedDomain: "newtonschool.co",
    });

    expect(user.role).toBe(ROLES.TEACHER);
  });

  it("still creates a TEACHER account for @newtonschool.co when hostedDomain is absent (email itself is already Google-verified)", async () => {
    const user = await findOrCreateFromGoogle({
      email: "staff2@newtonschool.co",
      name: "Staff Member Two",
      googleId: "google-sub-3",
      hostedDomain: null,
    });

    expect(user.role).toBe(ROLES.TEACHER);
  });

  it("does NOT grant TEACHER when hostedDomain is present but doesn't match", async () => {
    const user = await findOrCreateFromGoogle({
      email: "weird@newtonschool.co",
      name: "Mismatched Domain",
      googleId: "google-sub-4",
      hostedDomain: "some-other-domain.com",
    });

    expect(user.role).toBe(ROLES.STUDENT);
  });

  it("links Google to an existing password-based account by email instead of creating a duplicate", async () => {
    const passwordHash = await bcrypt.hash("password123", 10);
    const existing = await User.create({
      name: "Existing Student",
      email: "existing@gmail.com",
      urn: "EXIST001",
      passwordHash,
      role: ROLES.STUDENT,
    });

    const linked = await findOrCreateFromGoogle({
      email: "existing@gmail.com",
      name: "Existing Student",
      googleId: "google-sub-5",
      hostedDomain: null,
    });

    expect(linked._id.toString()).toBe(existing._id.toString());
    expect(linked.googleId).toBe("google-sub-5");
    // The password must still work - linking is additive, not destructive.
    expect(linked.passwordHash).toBe(passwordHash);

    const count = await User.countDocuments({ email: "existing@gmail.com" });
    expect(count).toBe(1);
  });

  it("repeat sign-in with the same googleId returns the same account, no duplicate", async () => {
    const first = await findOrCreateFromGoogle({
      email: "repeat@gmail.com",
      name: "Repeat Signer",
      googleId: "google-sub-6",
      hostedDomain: null,
    });

    const second = await findOrCreateFromGoogle({
      email: "repeat@gmail.com",
      name: "Repeat Signer",
      googleId: "google-sub-6",
      hostedDomain: null,
    });

    expect(second._id.toString()).toBe(first._id.toString());
    const count = await User.countDocuments({ googleId: "google-sub-6" });
    expect(count).toBe(1);
  });
});

// Non-regression guard: passwordHash becoming optional on the schema must
// not affect any existing password-only account's ability to log in.
describe("authService.authenticate - existing password accounts unaffected", () => {
  it("still logs in a normal password-based account exactly as before", async () => {
    const passwordHash = await bcrypt.hash("password123", 10);
    await User.create({
      name: "Password User",
      email: "password-user@example.com",
      urn: "PW001",
      passwordHash,
      role: ROLES.STUDENT,
    });

    const user = await authenticate("password-user@example.com", "password123");
    expect(user.email).toBe("password-user@example.com");
  });

  it("gives a clear error for a Google-only account attempting password login", async () => {
    await User.create({
      name: "Google Only",
      email: "google-only@gmail.com",
      passwordHash: null,
      googleId: "google-sub-7",
      role: ROLES.STUDENT,
    });

    await expect(authenticate("google-only@gmail.com", "anything")).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
