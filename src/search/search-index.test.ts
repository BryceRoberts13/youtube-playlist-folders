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
    ],
  },
  unfiled: ["PLcook"],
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

  it("finds unfiled playlists", () => {
    const index = buildSearchIndex(state);
    const hits = searchPlaylists(index, "cook");
    expect(hits[0]?.playlistId).toBe("PLcook");
  });
});
