import { describe, it, expect } from "vitest";
import { valuesToRows, detectHeaderRow } from "@/lib/connectors/google-sheets";

describe("valuesToRows edge cases", () => {
  it("duplicate headers are suffixed instead of overwriting each other", () => {
    const { columns, rows } = valuesToRows([
      ["Name", "Phone", "Phone"],
      ["Asha", "111", "222"],
    ]);
    expect(columns).toEqual(["Name", "Phone", "Phone (2)"]);
    expect(rows[0].values).toEqual({ Name: "Asha", Phone: "111", "Phone (2)": "222" });
  });
  it("suffix skips names already present in the sheet", () => {
    const { columns } = valuesToRows([["Phone", "Phone (2)", "Phone"], ["1", "2", "3"]]);
    expect(columns).toEqual(["Phone", "Phone (2)", "Phone (3)"]);
  });
  it("blank headers get positional names that cannot collide", () => {
    const { columns, rows } = valuesToRows([["Column 2", ""], ["x", "y"]], 1);
    expect(columns).toEqual(["Column 2", "Column 2 (2)"]);
    expect(rows[0].values).toEqual({ "Column 2": "x", "Column 2 (2)": "y" });
  });
  it("ragged rows: short rows padded, extra cells ignored, blanks skipped", () => {
    const { rows } = valuesToRows([
      ["Name", "Email"],
      ["Asha"],
      ["", ""],
      ["Ravi", "r@b.com", "extra"],
    ]);
    expect(rows).toEqual([
      { rowIndex: 2, values: { Name: "Asha", Email: "" } },
      { rowIndex: 4, values: { Name: "Ravi", Email: "r@b.com" } },
    ]);
  });
  it("pinned header row is honoured; out-of-range pin yields no rows", () => {
    const values = [["Title"], ["Name", "Email"], ["Asha", "a@b.com"]];
    expect(valuesToRows(values, 2).rows).toHaveLength(1);
    expect(valuesToRows(values, 99)).toEqual({ columns: [], rows: [] });
    expect(valuesToRows([])).toEqual({ columns: [], rows: [] });
    expect(detectHeaderRow([])).toBe(-1);
  });
});
