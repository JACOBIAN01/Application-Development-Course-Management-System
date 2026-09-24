jest.mock("google-auth-library", () => {
  const verifyIdToken = jest.fn();
  return { OAuth2Client: jest.fn().mockImplementation(() => ({ verifyIdToken })) };
});

const { OAuth2Client } = require("google-auth-library");
const { verifyGoogleToken } = require("../../src/services/googleAuthService");

const mockVerifyIdToken = new OAuth2Client().verifyIdToken;

beforeEach(() => {
  process.env.GOOGLE_OAUTH_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
  mockVerifyIdToken.mockReset();
});

describe("googleAuthService.verifyGoogleToken", () => {
  it("returns the profile from a verified token payload", async () => {
    mockVerifyIdToken.mockResolvedValue({
      getPayload: () => ({
        email: "person@example.com",
        email_verified: true,
        name: "A Person",
        sub: "google-sub-123",
        hd: "example.com",
      }),
    });

    const profile = await verifyGoogleToken("fake-credential");

    expect(profile).toEqual({
      email: "person@example.com",
      name: "A Person",
      googleId: "google-sub-123",
      hostedDomain: "example.com",
    });
  });

  it("rejects when Google reports the email as unverified", async () => {
    mockVerifyIdToken.mockResolvedValue({
      getPayload: () => ({
        email: "unverified@example.com",
        email_verified: false,
        name: "Unverified",
        sub: "google-sub-456",
      }),
    });

    await expect(verifyGoogleToken("fake-credential")).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects an invalid/expired credential", async () => {
    mockVerifyIdToken.mockRejectedValue(new Error("Token used too late"));

    await expect(verifyGoogleToken("bad-credential")).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects when no credential is provided", async () => {
    await expect(verifyGoogleToken(undefined)).rejects.toMatchObject({ statusCode: 400 });
  });
});
