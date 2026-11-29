jest.mock("../../src/services/googleSheetsClient", () => ({
  batchReadRanges: jest.fn(),
}));

const { batchReadRanges } = require("../../src/services/googleSheetsClient");
const { getProjectBreakdowns, clearCache } = require("../../src/services/projectBreakdownService");

const SHEET_ENV = "GOOGLE_SHEETS_MARKS_PORTAL_ID_ADYPU";

const terminalTab = [
  ["URN", "NAME", "EMAIL", "Terminal Project Repo", "Functional", "CLI", "OS", "UX", "Code", "Total Marks", "Remarks", "Final Marks"],
  ["E25B001", "Alice", "a@x", "https://github.com/a/t", "16", "15", "19", "17", "18", "85", "Raw note about row 12", "4"],
];
const desktopTab = [
  ["URN", "NAME", "EMAIL", "Desktop Project Repo", "Arch", "Native", "Persist", "UI", "Code", "Testing", "Total Marks (60)", "Remarks", "Final Marks (/5)", "Remarks (for students)"],
  ["e25b001 ", "Alice", "a@x", "https://github.com/a/d", "7", "4", "1", "4", "3", "1", "20", "Integrity: internal", "2", "Polite feedback"],
  ["E25B002", "Bob", "b@x", "https://github.com/b/d", "", "", "", "", "", "", "", "", "", ""],
];
const mobileTab = [["URN", "NAME", "EMAIL", "Mobile Project Repo"]];

describe("projectBreakdownService.getProjectBreakdowns", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearCache();
    process.env[SHEET_ENV] = "sheet-adypu";
    batchReadRanges.mockResolvedValue([terminalTab, desktopTab, mobileTab]);
  });

  afterAll(() => {
    delete process.env[SHEET_ENV];
  });

  it("reads components between the repo and Total Marks columns, with each tab's maximum", async () => {
    const result = await getProjectBreakdowns("E25B001", "ADYPU");

    expect(result.terminalProject.components.map((c) => [c.label, c.score, c.max])).toEqual([
      ["Functional", 16, 20],
      ["CLI", 15, 20],
      ["OS", 19, 20],
      ["UX", 17, 20],
      ["Code", 18, 20],
    ]);
    expect(result.terminalProject).toMatchObject({ total: 85, totalMax: 100, repo: "https://github.com/a/t" });
    expect(result.desktopProject).toMatchObject({ total: 20, totalMax: 60 });
    expect(result.desktopProject.components).toHaveLength(6);
  });

  it("reads the Mobile tab with 5-point components out of 30", async () => {
    batchReadRanges.mockResolvedValue([
      terminalTab,
      desktopTab,
      [
        ["URN", "NAME", "EMAIL", "Mobile Project Repo", "UI (5M)", "Nav (5M)", "Data (5M)", "UX (5M)", "Device (5M)", "Notif (5M)", "Total Marks (30)", "Final Marks (5)", "Remarks (for students)"],
        ["E25B001", "Alice", "a@x", "https://github.com/a/m", "4", "1", "2", "3", "1", "1", "12", "2", "• Total 12/30"],
      ],
    ]);
    const result = await getProjectBreakdowns("E25B001", "ADYPU");

    expect(result.mobileProject.components).toHaveLength(6);
    expect(result.mobileProject.components[0]).toMatchObject({ score: 4, max: 5 });
    expect(result.mobileProject).toMatchObject({ total: 12, totalMax: 30, remarks: "• Total 12/30" });
  });

  it("shows students only the 'Remarks (for students)' column", async () => {
    const result = await getProjectBreakdowns("E25B001", "ADYPU");

    expect(result.desktopProject.remarks).toBe("Polite feedback");
    expect(result.terminalProject.remarks).toBeNull(); // no student column on this tab
    expect(result.desktopProject).not.toHaveProperty("staffRemarks");
  });

  it("adds the reviewer's remarks for staff", async () => {
    const result = await getProjectBreakdowns("E25B001", "ADYPU", { includeStaffRemarks: true });

    expect(result.terminalProject.staffRemarks).toBe("Raw note about row 12");
    expect(result.desktopProject.staffRemarks).toBe("Integrity: internal");
  });

  it("returns null for an ungraded row, a tab without marks, and an unknown student", async () => {
    const bob = await getProjectBreakdowns("E25B002", "ADYPU");
    expect(bob.desktopProject).toBeNull();
    expect(bob.mobileProject).toBeNull();

    const nobody = await getProjectBreakdowns("NOPE", "ADYPU");
    expect(nobody).toEqual({ terminalProject: null, desktopProject: null, mobileProject: null });
  });

  it("treats a campus without a sheet, or without these tabs, as nothing published", async () => {
    expect(await getProjectBreakdowns("E25B001", "RU")).toEqual({
      terminalProject: null,
      desktopProject: null,
      mobileProject: null,
    });

    batchReadRanges.mockRejectedValueOnce(new Error("Unable to parse range: 'Terminal'!A1:Z"));
    clearCache();
    expect((await getProjectBreakdowns("E25B001", "ADYPU")).terminalProject).toBeNull();
  });

  it("reads the sheet once within the cache window", async () => {
    await getProjectBreakdowns("E25B001", "ADYPU");
    await getProjectBreakdowns("E25B002", "ADYPU");
    expect(batchReadRanges).toHaveBeenCalledTimes(1);
  });

  it("turns other Sheets failures into a 502", async () => {
    batchReadRanges.mockRejectedValueOnce(new Error("socket hang up"));
    jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(getProjectBreakdowns("E25B001", "ADYPU")).rejects.toMatchObject({ statusCode: 502 });
    console.error.mockRestore();
  });
});
