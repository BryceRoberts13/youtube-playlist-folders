import { describe, it, expect } from "vitest";
import { applyPlaylistRefresh } from "./refresh-playlists";
import type { ExtensionState } from "../types";

function emptyState(): ExtensionState {
  return {
    schemaVersion: 1,
    revision: 0,
    root: { type: "folder", id: "root", name: "Playlists", children: [] },
    unfiled: [],
    meta: {},
    prefs: { libraryInjectEnabled: true },
  };
}

describe("applyPlaylistRefresh", () => {
  it("adds new fetched playlists to root and meta", () => {
    const state = emptyState();
    const next = applyPlaylistRefresh(state, [
      { playlistId: "PLnew", title: "Fresh", videoCount: 3 },
    ]);
    expect(next.unfiled).not.toContain("PLnew");
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLnew")
    ).toBe(true);
    expect(next.meta.PLnew.title).toBe("Fresh");
    expect(next.meta.PLnew.missing).toBe(false);
  });

  it("marks tree playlists missing when not in fetch", () => {
    const state = emptyState();
    state.root.children.push({
      type: "playlist",
      id: "node-1",
      playlistId: "PLgone",
    });
    state.meta.PLgone = {
      playlistId: "PLgone",
      title: "Old",
      updatedAt: 1,
    };

    const next = applyPlaylistRefresh(state, [
      { playlistId: "PLother", title: "Other" },
    ]);

    expect(next.meta.PLgone.missing).toBe(true);
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLother")
    ).toBe(true);
    expect(next.unfiled).not.toContain("PLother");
  });

  it("clears missing when playlist returns in fetch", () => {
    const state = emptyState();
    state.root.children.push({
      type: "playlist",
      id: "node-1",
      playlistId: "PLback",
    });
    state.meta.PLback = {
      playlistId: "PLback",
      title: "Back",
      updatedAt: 1,
      missing: true,
    };

    const next = applyPlaylistRefresh(state, [
      { playlistId: "PLback", title: "Back again", videoCount: 2 },
    ]);

    expect(next.meta.PLback.missing).toBe(false);
    expect(next.meta.PLback.title).toBe("Back again");
  });

  it("returns same state reference when nothing changed", () => {
    const state = emptyState();
    state.unfiled = ["PLsame"];
    state.meta.PLsame = {
      playlistId: "PLsame",
      title: "Same",
      videoCount: 1,
      updatedAt: 100,
    };

    const next = applyPlaylistRefresh(state, [
      { playlistId: "PLsame", title: "Same", videoCount: 1 },
    ]);

    expect(next).toBe(state);
  });

  it("preserves video count when refresh payload omits it", () => {
    const state = emptyState();
    state.root.children.push({
      type: "playlist",
      id: "node-1",
      playlistId: "PLkeep",
    });
    state.meta.PLkeep = {
      playlistId: "PLkeep",
      title: "Keep Count",
      videoCount: 9,
      updatedAt: 1,
    };

    const next = applyPlaylistRefresh(state, [
      {
        playlistId: "PLkeep",
        title: "Keep Count",
        thumbnailUrl: "https://i.ytimg.com/new.jpg",
      },
    ]);

    expect(next.meta.PLkeep.videoCount).toBe(9);
    expect(next.meta.PLkeep.thumbnailUrl).toBe("https://i.ytimg.com/new.jpg");
  });
});
