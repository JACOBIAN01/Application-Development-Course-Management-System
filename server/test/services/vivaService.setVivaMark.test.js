jest.mock("../../src/services/googleSheetsClient", () => ({
  readRange: jest.fn(),
  updateRange: jest.fn().mockResolvedValue(undefined),
  appendRow: jest.fn().mockResolvedValue(undefined),
  clearRange: jest.fn().mockResolvedValue(undefined),
}));

const { readRange, updateRange, appendRow } = require("../../src/services/googleSheetsClient");
const { setVivaMark, getVivaMarks } = require("../../src/services/vivaService");

const SHEET_ENV = "GOOGLE_SHEETS_VIVA_MARKS_ID_ADYPU";
const base = { urn: "E25CS001", name: "Alice", campusName: "ADYPU" };

describe("vivaService viva mark", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env[SHEET_ENV] = "sheet-adypu";
  });

  afterAll(() => {
    delete process.env[SHEET_ENV];
  });

  it("reads the single viva column", async () => {
    readRange.mockResolvedValue([["E25CS001", "Alice", "7", "9"]]);
    expect(await getVivaMarks("E25CS001", "ADYPU")).toEqual({ viva: 7 });
  });

  it("overwrites column C of the existing row, matching URNs regardless of case/spaces", async () => {
    readRange.mockResolvedValue([["X", "Other", ""], [" e25cs001 ", "Alice", "6"]]);
    const result = await setVivaMark({ ...base, value: 8, expectedOldValue: 6 });
    expect(updateRange).toHaveBeenCalledWith("sheet-adypu", "'Viva Marks'!C3", [[8]]);
    expect(appendRow).not.toHaveBeenCalled();
    expect(result).toEqual({ oldValue: 6, newValue: 8 });
  });

  it("compares the expected value as a number", async () => {
    readRange.mockResolvedValue([["E25CS001", "Alice", "8.0"]]);
    await setVivaMark({ ...base, value: 9, expectedOldValue: 8 });
    expect(updateRange).toHaveBeenCalled();
  });

  it("appends a row when the student has none", async () => {
    readRange.mockResolvedValue([]);
    await setVivaMark({ ...base, value: 5, expectedOldValue: null });
    expect(appendRow).toHaveBeenCalledWith("sheet-adypu", "'Viva Marks'!A:C", [["E25CS001", "Alice", 5]]);
  });

  it("clears the cell for a blank mark", async () => {
    readRange.mockResolvedValue([["E25CS001", "Alice", "4"]]);
    await setVivaMark({ ...base, value: null, expectedOldValue: 4 });
    expect(updateRange).toHaveBeenCalledWith("sheet-adypu", "'Viva Marks'!C2", [[""]]);
  });

  it("refuses with 409 when the sheet changed since it was loaded, unless forced", async () => {
    readRange.mockResolvedValue([["E25CS001", "Alice", "7"]]);
    await expect(setVivaMark({ ...base, value: 9, expectedOldValue: 8 })).rejects.toMatchObject({ statusCode: 409 });
    expect(updateRange).not.toHaveBeenCalled();

    await setVivaMark({ ...base, value: 9, expectedOldValue: 8, force: true });
    expect(updateRange).toHaveBeenCalledWith("sheet-adypu", "'Viva Marks'!C2", [[9]]);
  });

  it("fails clearly with no URN or no sheet for the campus", async () => {
    await expect(setVivaMark({ ...base, urn: null, value: 5 })).rejects.toMatchObject({ statusCode: 400 });
    await expect(setVivaMark({ ...base, campusName: "SVYASA", value: 5 })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("maps a Sheets failure to 502", async () => {
    readRange.mockRejectedValue(new Error("quota"));
    await expect(setVivaMark({ ...base, value: 5, expectedOldValue: null })).rejects.toMatchObject({ statusCode: 502 });
  });
});
