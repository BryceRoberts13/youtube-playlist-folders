import { describe, it, expect } from "vitest";
import {
  findCreatedPlaylistId,
  shouldInjectCreateFolderRow,
} from "./create-dialog-helpers";

describe("shouldInjectCreateFolderRow", () => {
  it("is true for dialogs that look like New playlist", () => {
    expect(
      shouldInjectCreateFolderRow({
        hasTitleField: true,
        headingText: "New playlist",
        alreadyEnhanced: false,
      })
    ).toBe(true);
  });

  it("is false when already enhanced", () => {
    expect(
      shouldInjectCreateFolderRow({
        hasTitleField: true,
        headingText: "New playlist",
        alreadyEnhanced: true,
      })
    ).toBe(false);
  });

  it("is false without a title field", () => {
    expect(
      shouldInjectCreateFolderRow({
        hasTitleField: false,
        headingText: "New playlist",
        alreadyEnhanced: false,
      })
    ).toBe(false);
  });
});

describe("findCreatedPlaylistId", () => {
  it("prefers an id present only after create", () => {
    const before = new Set(["PLold"]);
    const after = [
      { playlistId: "PLold", title: "Old" },
      { playlistId: "PLnew", title: "Fresh" },
    ];
    expect(findCreatedPlaylistId(before, after, "Fresh")).toBe("PLnew");
  });

  it("falls back to title match among new ids", () => {
    const before = new Set<string>();
    const after = [
      { playlistId: "PLa", title: "Alpha" },
      { playlistId: "PLb", title: "Beta Mix" },
    ];
    expect(findCreatedPlaylistId(before, after, "Beta Mix")).toBe("PLb");
  });

  it("returns null when nothing matches", () => {
    expect(
      findCreatedPlaylistId(new Set(["PLold"]), [{ playlistId: "PLold", title: "Old" }], "Nope")
    ).toBeNull();
  });
});
