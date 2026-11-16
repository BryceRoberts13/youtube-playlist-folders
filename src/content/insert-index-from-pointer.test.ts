import { describe, expect, it } from "vitest";
import {
  folderDropMode,
  insertIndexFromPointer,
  insertSideFromPointer,
} from "./insert-index-from-pointer";

describe("insertIndexFromPointer", () => {
  const rect = { left: 100, top: 200, width: 80, height: 40 };

  it("inserts before when pointer is in the first half (y axis)", () => {
    expect(insertIndexFromPointer(1, { clientX: 140, clientY: 210 }, rect, "y")).toBe(1);
  });

  it("inserts after when pointer is in the second half (y axis)", () => {
    expect(insertIndexFromPointer(1, { clientX: 140, clientY: 230 }, rect, "y")).toBe(2);
  });

  it("inserts before when pointer is in the first half (x axis)", () => {
    expect(insertIndexFromPointer(0, { clientX: 120, clientY: 220 }, rect, "x")).toBe(0);
  });

  it("inserts after when pointer is in the second half (x axis)", () => {
    expect(insertIndexFromPointer(0, { clientX: 150, clientY: 220 }, rect, "x")).toBe(1);
  });

  it("auto axis uses the dominant offset from center", () => {
    // Mostly to the right of center → after
    expect(insertIndexFromPointer(0, { clientX: 175, clientY: 215 }, rect, "auto")).toBe(1);
    // Mostly below center → after
    expect(insertIndexFromPointer(0, { clientX: 140, clientY: 235 }, rect, "auto")).toBe(1);
    // Mostly left of center → before
    expect(insertIndexFromPointer(1, { clientX: 105, clientY: 215 }, rect, "auto")).toBe(1);
  });
});

describe("insertSideFromPointer", () => {
  const rect = { left: 100, top: 200, width: 80, height: 40 };

  it("returns before for the first half on x", () => {
    expect(insertSideFromPointer({ clientX: 120, clientY: 220 }, rect, "x")).toBe("before");
  });

  it("returns after for the second half on x", () => {
    expect(insertSideFromPointer({ clientX: 150, clientY: 220 }, rect, "x")).toBe("after");
  });

  it("returns before for the first half on y", () => {
    expect(insertSideFromPointer({ clientX: 140, clientY: 210 }, rect, "y")).toBe("before");
  });

  it("returns after for the second half on y", () => {
    expect(insertSideFromPointer({ clientX: 140, clientY: 230 }, rect, "y")).toBe("after");
  });
});

describe("folderDropMode", () => {
  it("nests into a collapsed folder", () => {
    expect(folderDropMode({ collapsed: true, siblingReorderEnabled: true })).toBe("nest");
  });

  it("reorders siblings on an expanded folder when custom sort is on", () => {
    expect(folderDropMode({ collapsed: false, siblingReorderEnabled: true })).toBe("sibling");
  });

  it("nests into an expanded folder when sibling reorder is off", () => {
    expect(folderDropMode({ collapsed: false, siblingReorderEnabled: false })).toBe("nest");
  });
});
