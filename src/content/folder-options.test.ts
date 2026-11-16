import { describe, it, expect } from "vitest";
import { buildFolderOptions, NONE_FOLDER_ID } from "./folder-options";
import type { FolderNode } from "../types";

function folder(
  id: string,
  name: string,
  children: FolderNode["children"] = []
): FolderNode {
  return { type: "folder", id, name, children };
}

describe("buildFolderOptions", () => {
  it("starts with None (root) sentinel", () => {
    const root = folder("root", "Playlists");
    const options = buildFolderOptions(root);
    expect(options[0]).toEqual({
      id: NONE_FOLDER_ID,
      label: "None (root)",
    });
  });

  it("lists nested folders with indentation", () => {
    const root = folder("root", "Playlists", [
      folder("a", "CS", [folder("a1", "Algorithms")]),
      folder("b", "Music"),
    ]);
    const options = buildFolderOptions(root);
    expect(options.map((o) => o.label)).toEqual([
      "None (root)",
      "CS",
      "\u00A0\u00A0Algorithms",
      "Music",
    ]);
    expect(options.map((o) => o.id)).toEqual([NONE_FOLDER_ID, "a", "a1", "b"]);
  });

  it("does not include playlist children as options", () => {
    const root = folder("root", "Playlists", [
      folder("a", "CS", [{ type: "playlist", id: "n1", playlistId: "PLx" }]),
    ]);
    const options = buildFolderOptions(root);
    expect(options).toHaveLength(2);
    expect(options[1]?.id).toBe("a");
  });
});
