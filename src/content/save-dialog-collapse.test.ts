import { describe, expect, it } from "vitest";
import { isSaveDialogSectionVisible } from "./save-dialog";

describe("isSaveDialogSectionVisible", () => {
  it("shows items when no ancestor folders are collapsed", () => {
    expect(isSaveDialogSectionVisible(["f1", "f2"], new Set())).toBe(true);
  });

  it("hides items when any ancestor folder is collapsed", () => {
    expect(isSaveDialogSectionVisible(["f1", "f2"], new Set(["f1"]))).toBe(false);
    expect(isSaveDialogSectionVisible(["f1", "f2"], new Set(["f2"]))).toBe(false);
  });

  it("shows nested headers when only deeper folders are collapsed", () => {
    expect(isSaveDialogSectionVisible(["f1"], new Set(["f2"]))).toBe(true);
  });
});
