import { describe, expect, it } from "vitest";
import { categorySeed } from "@/mocks/events";
import { movedIds, orderChanges } from "./reorder";

const categories = categorySeed();
const ids = categories.map((category) => category.id);
const [music, dj, theme] = ids;

describe("category reorder (P-7)", () => {
  it("moves an id before or after another", () => {
    expect(movedIds(["a", "b", "c"], "c", "a", false)).toEqual(["c", "a", "b"]);
    expect(movedIds(["a", "b", "c"], "a", "b", true)).toEqual(["b", "a", "c"]);
  });

  it("patches only the rows whose position changed", () => {
    if (!music || !dj || !theme) throw new Error("no fixtures");
    expect(orderChanges(categories, movedIds(ids, dj, music, false))).toEqual([
      { id: dj, sortOrder: 0 },
      { id: music, sortOrder: 1 },
    ]);
    expect(orderChanges(categories, ids)).toEqual([]);
  });
});
