import { expect, test } from "vitest";
import { changedLines } from "./repair";

const source = `def remove_extras(lst):
    new_lst = []
    for i in range(len(lst)):
        if lst[i] != new_lst:
            new_lst += lst[i]
    return new_lst
`;

test("matches Refactory's re-printed lines to the student's text", () => {
  const diff = [
    "-        if ( lst [ i ] != new_lst ) :",
    "-            new_lst += lst [ i ]",
    "+        if ( lst [ i ] not in new_lst ) :",
    "+            new_lst += [ lst [ i ] ]",
  ].join("\n");
  expect([...changedLines(source, diff)]).toEqual([3, 4]);
});

test("ignores removed blank lines and added lines", () => {
  expect(changedLines(source, "-\n-   \n+    return new_lst").size).toBe(0);
});
