import { describe, expect, it } from "vitest";
import type { PlaylistMeta, TreeNode } from "../types";
import { isShownInTree } from "./folder-tree-view";

const folder: TreeNode = {
  type: "folder",
  id: "f1",
  name: "CS",
  children: [],
};

const playlist: TreeNode = {
  type: "playlist",
  id: "p1",
  playlistId: "PLgone",
};

function meta(missing?: boolean): Record<string, PlaylistMeta> {
  return {
    PLgone: {
      playlistId: "PLgone",
      title: "Gone",
      updatedAt: 0,
      ...(missing ? { missing: true } : {}),
    },
  };
}

describe("isShownInTree", () => {
  it("shows playlists even when an old missing flag is set", () => {
    expect(isShownInTree(playlist, meta(true))).toBe(true);
  });

  it("shows playlists that have no missing flag", () => {
    expect(isShownInTree(playlist, meta(false))).toBe(true);
    expect(isShownInTree(playlist, {})).toBe(true);
  });

  it("always shows folders", () => {
    expect(isShownInTree(folder, meta(true))).toBe(true);
  });
});
