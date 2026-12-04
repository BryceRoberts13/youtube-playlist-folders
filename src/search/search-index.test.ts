import { describe, it, expect } from "vitest";
import { buildSearchIndex, searchPlaylists } from "./search-index";
import type { ExtensionState } from "../types";

const state: ExtensionState = {
  schemaVersion: 1,
  revision: 1,
  root: {
    type: "folder",
    id: "root",
    name: "Playlists",
    children: [
      {
        type: "folder",
        id: "f1",
        name: "CS",
        children: [
          { type: "playlist", id: "p1", playlistId: "PLalgo" },
        ],
      },
      { type: "playlist", id: "p2", playlistId: "PLcook" },
    ],
  },
  meta: {
    PLalgo: { playlistId: "PLalgo", title: "Algorithms", updatedAt: 0 },
    PLcook: { playlistId: "PLcook", title: "Cooking Basics", updatedAt: 0 },
  },
  prefs: { libraryInjectEnabled: true },
};

describe("searchPlaylists", () => {
  it("matches title substring", () => {
    const index = buildSearchIndex(state);
    const hits = searchPlaylists(index, "algo");
    expect(hits[0]?.playlistId).toBe("PLalgo");
    expect(hits[0]?.breadcrumb).toContain("CS");
  });

  it("includes playlists even when an old missing flag is set", () => {
    const withMissing: ExtensionState = {
      ...state,
      root: {
        ...state.root,
        children: [
          ...state.root.children,
          { type: "playlist", id: "p3", playlistId: "PLgone" },
        ],
      },
      meta: {
        ...state.meta,
        PLgone: {
          playlistId: "PLgone",
          title: "Deleted Playlist",
          updatedAt: 0,
          missing: true,
        },
      },
    };
    const index = buildSearchIndex(withMissing);
    expect(index.map((entry) => entry.playlistId)).toContain("PLgone");
    expect(searchPlaylists(index, "Deleted")[0]?.playlistId).toBe("PLgone");
  });

  it("finds playlists filed at the root", () => {
    const index = buildSearchIndex(state);
    const hits = searchPlaylists(index, "cook");
    expect(hits[0]?.playlistId).toBe("PLcook");
    expect(hits[0]?.breadcrumb).toBe("Playlists");
  });
});
