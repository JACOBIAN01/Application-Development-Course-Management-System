jest.mock("../../src/services/googleSheetsClient", () => ({
  readRange: jest.fn(),
  updateRange: jest.fn(),
}));

process.env.GOOGLE_SHEETS_PROBLEM_STATEMENTS_ID = "sheet-id";

let service;
let readRange;
let updateRange;

beforeEach(() => {
  jest.resetModules();
  jest.spyOn(console, "error").mockImplementation(() => {});
  ({ readRange, updateRange } = require("../../src/services/googleSheetsClient"));
  service = require("../../src/services/problemStatementService");
});

const HEADER = [["PS", "Title", "Description", "Status", "Email"]];

describe("ensureCampusColumn", () => {
  it("creates the header in the first empty cell right of column E", async () => {
    readRange.mockResolvedValue(HEADER);
    await expect(service.ensureCampusColumn("ADYPU")).resolves.toBe(5);
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!F1", [["ADYPU Email"]]);
  });

  it("reuses an existing header without writing", async () => {
    readRange.mockResolvedValue([[...HEADER[0], "ADYPU Email", "RU Email"]]);
    await expect(service.ensureCampusColumn("ru")).resolves.toBe(6);
    expect(updateRange).not.toHaveBeenCalled();
  });

  it("never overwrites a non-empty cell", async () => {
    readRange.mockResolvedValue([[...HEADER[0], "Admin Notes"]]);
    await expect(service.ensureCampusColumn("RU")).resolves.toBe(6);
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!G1", [["RU Email"]]);
  });
});

describe("markChosen / releaseChosen", () => {
  it("writes D:E and the campus cell", async () => {
    readRange.mockResolvedValue([[...HEADER[0], "ADYPU Email"]]);
    await service.markChosen({ rowNumber: 7 }, "a@x.edu", "ADYPU");
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!D7:E7", [["Chosen", "a@x.edu"]]);
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!F7", [["a@x.edu"]]);
  });

  it("without a campus behaves as before", async () => {
    await service.markChosen({ rowNumber: 7 }, "a@x.edu");
    expect(updateRange).toHaveBeenCalledTimes(1);
    expect(readRange).not.toHaveBeenCalled();
  });

  it("does not throw when the campus write fails", async () => {
    readRange.mockRejectedValue(new Error("boom"));
    await expect(service.markChosen({ rowNumber: 7 }, "a@x.edu", "ADYPU")).resolves.toBeUndefined();
  });

  it("release clears only that campus's cell", async () => {
    readRange.mockImplementation(async (_id, range) =>
      range.endsWith("1:1") ? [[...HEADER[0], "ADYPU Email", "RU Email"]] : [["PS1", "T", "D"]]
    );
    await service.releaseChosen("PS1", "RU");
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!D2:E2", [["Not Chosen", ""]]);
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!G2", [[""]]);
    expect(updateRange).toHaveBeenCalledTimes(2);
  });

  // Row 2 layout: A-E, then F = ADYPU Email, G = RU Email.
  function mockRow(row, status = "Chosen") {
    readRange.mockImplementation(async (_id, range) => {
      if (range.endsWith("1:1")) return [[...HEADER[0], "ADYPU Email", "RU Email"]];
      return [["PS1", "T", "D", status, ...row.slice(4)]];
    });
  }

  it("release keeps the row Chosen while another campus still holds it", async () => {
    mockRow(["PS1", "T", "D", "Chosen", "ru@x.edu", "adypu@x.edu", "ru@x.edu"]);
    await service.releaseChosen("PS1", "RU");
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!D2:E2", [["Chosen", "adypu@x.edu"]]);
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!G2", [[""]]);
  });

  it("release resets the row once the last campus lets go", async () => {
    mockRow(["PS1", "T", "D", "Chosen", "ru@x.edu", "", "ru@x.edu"]);
    await service.releaseChosen("PS1", "RU");
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!D2:E2", [["Not Chosen", ""]]);
  });

  it("release never touches a Shared row", async () => {
    mockRow(["PS1", "T", "D", "Shared"], "Shared");
    await service.releaseChosen("PS1", "RU");
    expect(updateRange).not.toHaveBeenCalled();
  });
});

describe("renameCampusColumn", () => {
  it("renames the header in place", async () => {
    readRange.mockResolvedValue([[...HEADER[0], "ADYPU Email"]]);
    await service.renameCampusColumn("ADYPU", "ADYPU Pune");
    expect(updateRange).toHaveBeenCalledWith("sheet-id", "'Problem Statements'!F1", [["ADYPU Pune Email"]]);
  });
});
