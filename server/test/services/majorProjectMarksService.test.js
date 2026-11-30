jest.mock("../../src/services/googleSheetsClient", () => ({
  readRange: jest.fn(),
  batchReadRanges: jest.fn(),
}));

const { readRange, batchReadRanges } = require("../../src/services/googleSheetsClient");
const { getMajorProjectMarks, clearCache } = require("../../src/services/majorProjectMarksService");

const ENV = {
  GOOGLE_SHEETS_MAJOR_EVAL_ID: "eval-sheet",
  GOOGLE_SHEETS_AD_VIDEO_ID: "ad-sheet",
  GOOGLE_SHEETS_ISD_VIDEO_ID: "isd-sheet",
};

// Evaluation: A team, B instructor, C URN, D name, E ISD?, F consistency, G project, ... L remarks, M project remarks
function evaluationRow(team, urn, consistency, remarks = "Keep going", project = "", projectRemarks = "") {
  return [team, "", urn, "Name", "No", consistency, project, "", "", "", "", remarks, projectRemarks];
}
// Consistency Detail: B URN, F commits, G active days, M date case
function detailRow(urn, commits, activeDays, dateCase = "") {
  return ["G", urn, "Name", "gh", "", commits, activeDays, "", "", "", "", "", dateCase];
}
// Project Breakdown: A team, B repo, C what, D stack, E branch, F-J scores, K total, L remarks, M-Q feedback, R combined
function projectRow(team, scores, total) {
  return [team, "https://github.com/x/y", "An app", "Node", "main", ...scores, total, "Good work", "f1", "f2", "f3", "f4", "f5", "combined"];
}
// Grades: A URN, B name, C-G Q1-Q5, H total, I question feedback, J detailed feedback, K remarks (internal)
function videoRow(urn, total) {
  return [urn, "Name", "7", "7", "7", "7", "7", total, "Q feedback", "Detailed", "Draft (pilot)"];
}

function mockSheets({ evaluation, detail, projects, ad = [], isd = [] }) {
  batchReadRanges.mockResolvedValue([evaluation, detail, projects]);
  readRange.mockImplementation(async (spreadsheetId) => (spreadsheetId === "ad-sheet" ? ad : isd));
}

describe("majorProjectMarksService.getMajorProjectMarks", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearCache();
    Object.assign(process.env, ENV);
  });

  afterAll(() => {
    Object.keys(ENV).forEach((key) => delete process.env[key]);
  });

  it("adds the three parts to /100 and weights it to /15", async () => {
    mockSheets({
      evaluation: [evaluationRow("Group 1", "E25B001", "20")],
      detail: [detailRow("E25B001", "11", "4")],
      projects: [projectRow("Group 1", ["8", "6", "4", "3", "1"], "22")],
      ad: [videoRow("E25B001", "35.5")],
    });

    const result = await getMajorProjectMarks("E25B001");

    expect(result.total100).toBe(77.5);
    expect(result.total15).toBe(11.63);
    expect(result.consistency).toEqual({ mark: 20, remarks: "Keep going", commits: 11, activeDays: 4, backDated: false });
    expect(result.project.teamId).toBe("Group 1");
    expect(result.project.criteria.map((c) => [c.label, c.score, c.max, c.feedback])).toEqual([
      ["Core Functionality", 8, 10, "f1"],
      ["End-to-End Integration", 6, 8, "f2"],
      ["Code Quality & Structure", 4, 6, "f3"],
      ["Completeness & Stability", 3, 4, "f4"],
      ["Documentation & Setup", 1, 2, "f5"],
    ]);
    expect(result.project.combinedFeedback).toBe("combined");
    expect(result.video.source).toBe("AD");
    expect(result.video.total).toBe(35.5);
    expect(result.video).not.toHaveProperty("remarks");
  });

  it("uses a member's own project mark and remarks when the instructor overrides the team's", async () => {
    mockSheets({
      evaluation: [
        evaluationRow("Group 1", "E25B001", "10", "Keep going", "19", "Own copy"),
        evaluationRow("Group 1", "E25B002", "0", "No commits", "0", "Your project mark is 0."),
      ],
      detail: [],
      projects: [projectRow("Group 1", ["7", "4", "4", "3", "1"], "19")],
      ad: [videoRow("E25B001", "36"), videoRow("E25B002", "20")],
    });

    const teammate = await getMajorProjectMarks("E25B001");
    expect(teammate.project).toMatchObject({ total: 19, teamTotal: 19, remarks: "Good work" });
    expect(teammate).toMatchObject({ total100: 65, total15: 9.75 });

    const overridden = await getMajorProjectMarks("E25B002");
    expect(overridden.project).toMatchObject({ total: 0, teamTotal: 19, remarks: "Your project mark is 0." });
    expect(overridden).toMatchObject({ total100: 20, total15: 3 });
  });

  it("finds the video in the ISD Online sheet and matches URNs regardless of case", async () => {
    mockSheets({
      evaluation: [evaluationRow("Group 2", "e25b002", "10")],
      detail: [detailRow(" E25B002 ", "5", "2")],
      projects: [projectRow("Group 2", ["5", "5", "5", "2", "1"], "18")],
      isd: [videoRow("E25B002", "30")],
    });

    const result = await getMajorProjectMarks("E25B002");

    expect(result.video.source).toBe("ISD Online");
    expect(result.consistency.commits).toBe(5);
    expect(result.total100).toBe(58);
  });

  it("leaves the total empty until the video is graded", async () => {
    mockSheets({
      evaluation: [evaluationRow("Group 1", "E25B001", "20")],
      detail: [detailRow("E25B001", "11", "4")],
      projects: [projectRow("Group 1", ["8", "6", "4", "3", "1"], "22")],
    });

    const result = await getMajorProjectMarks("E25B001");

    expect(result.video).toBeNull();
    expect(result.total100).toBeNull();
    expect(result.total15).toBeNull();
    expect(result.project.total).toBe(22);
  });

  it("marks commits as back-dated only for the 'typed dates' case", async () => {
    mockSheets({
      evaluation: [evaluationRow("G", "A1", "5"), evaluationRow("G", "A2", "5")],
      detail: [detailRow("A1", "3", "1", "typed dates"), detailRow("A2", "3", "1", "some late commits")],
      projects: [],
    });

    expect((await getMajorProjectMarks("A1")).consistency.backDated).toBe(true);
    expect((await getMajorProjectMarks("A2")).consistency.backDated).toBe(false);
  });

  it("returns empty marks for a student not in the sheets", async () => {
    mockSheets({ evaluation: [], detail: [], projects: [] });

    expect(await getMajorProjectMarks("NOPE")).toEqual({
      total100: null,
      total15: null,
      consistency: null,
      project: null,
      video: null,
    });
  });

  it("reuses the parsed sheets within the cache window", async () => {
    mockSheets({ evaluation: [], detail: [], projects: [] });

    await getMajorProjectMarks("A1");
    await getMajorProjectMarks("A2");

    expect(batchReadRanges).toHaveBeenCalledTimes(1);
  });

  it("turns a Sheets failure into a 502 and does not cache it", async () => {
    batchReadRanges.mockRejectedValueOnce(new Error("socket hang up"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(getMajorProjectMarks("A1")).rejects.toMatchObject({ statusCode: 502 });

    mockSheets({ evaluation: [], detail: [], projects: [] });
    await expect(getMajorProjectMarks("A1")).resolves.toMatchObject({ total100: null });
    console.error.mockRestore();
  });
});
