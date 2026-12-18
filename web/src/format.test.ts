import { describe, expect, it } from "vitest";
import { reprItems } from "./format";

describe("reprItems", () => {
  it("splits a list at its own commas only", () => {
    expect(reprItems("[('M', 35), ('F', 19)]")).toEqual(["('M', 35)", "('F', 19)"]);
    expect(reprItems("[[1, 2], [3]]")).toEqual(["[1, 2]", "[3]"]);
  });

  it("keeps commas inside strings", () => {
    expect(reprItems(`['a, b', "c'd", 'e\\'s']`)).toEqual(["'a, b'", `"c'd"`, "'e\\'s'"]);
  });

  it("reads empty and one-item collections", () => {
    expect(reprItems("[]")).toEqual([]);
    expect(reprItems("(1,)")).toEqual(["1"]);
  });

  it("leaves other values alone", () => {
    expect(reprItems("None")).toBeNull();
    expect(reprItems("{1: 2}")).toBeNull();
  });
});
