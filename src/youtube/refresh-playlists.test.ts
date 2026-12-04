import { describe, it, expect } from "vitest";
import { applyLibraryImport } from "./refresh-playlists";
import type { ExtensionState } from "../types";

function emptyState(): ExtensionState {
  return {
    schemaVersion: 1,
    revision: 0,
    root: { type: "folder", id: "root", name: "Playlists", children: [] },
    meta: {},
    prefs: { libraryInjectEnabled: true },
  };
}

describe("applyLibraryImport", () => {
  it("files new playlists into the root and seals the library", () => {
    const state = emptyState();
    const next = applyLibraryImport(state, [
      { playlistId: "PLnew", title: "Fresh", videoCount: 3 },
    ]);
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLnew")
    ).toBe(true);
    expect(next.meta.PLnew.title).toBe("Fresh");
    expect(next.meta.PLnew.videoCount).toBe(3);
    expect(next.meta.PLnew.missing).toBeUndefined();
    expect(next.prefs.libraryImported).toBe(true);
    expect(next.revision).toBe(1);
  });

  it("keeps saved playlists YouTube did not return", () => {
    const state = emptyState();
    state.root.children.push({
      type: "playlist",
      id: "node-1",
      playlistId: "PLkept",
    });
    state.meta.PLkept = {
      playlistId: "PLkept",
      title: "Kept",
      updatedAt: 1,
    };

    const next = applyLibraryImport(state, [
      { playlistId: "PLother", title: "Other" },
    ]);

    expect(next.meta.PLkept.missing).toBeUndefined();
    expect(next.meta.PLkept.title).toBe("Kept");
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLkept")
    ).toBe(true);
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLother")
    ).toBe(true);
    expect(next.prefs.libraryImported).toBe(true);
  });

  it("leaves a playlist that is already filed in its folder", () => {
    const state = emptyState();
    state.root.children.push({
      type: "folder",
      id: "f1",
      name: "CS",
      children: [{ type: "playlist", id: "n1", playlistId: "PLfiled" }],
    });
    state.meta.PLfiled = {
      playlistId: "PLfiled",
      title: "Filed",
      updatedAt: 1,
    };

    const next = applyLibraryImport(state, [
      { playlistId: "PLfiled", title: "Filed renamed", videoCount: 4 },
    ]);

    const folder = next.root.children[0];
    expect(folder?.type).toBe("folder");
    if (folder?.type === "folder") {
      expect(folder.children).toEqual([
        { type: "playlist", id: "n1", playlistId: "PLfiled" },
      ]);
    }
    expect(
      next.root.children.some((c) => c.type === "playlist")
    ).toBe(false);
    expect(next.meta.PLfiled.title).toBe("Filed renamed");
    expect(next.meta.PLfiled.videoCount).toBe(4);
  });

  it("does not add or retitle playlists once the library has been imported", () => {
    const state = emptyState();
    state.prefs.libraryImported = true;
    state.root.children.push({ type: "playlist", id: "n1", playlistId: "PLsame" });
    state.meta.PLsame = {
      playlistId: "PLsame",
      title: "Same",
      updatedAt: 1,
    };

    const next = applyLibraryImport(state, [
      { playlistId: "PLnew", title: "Fresh" },
      { playlistId: "PLsame", title: "Renamed", videoCount: 9 },
    ]);

    expect(next).toBe(state);
  });

  it("clears a stored missing flag and keeps that playlist", () => {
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

    const next = applyLibraryImport(state, [
      { playlistId: "PLother", title: "Other" },
    ]);

    expect(next.meta.PLback.missing).toBeUndefined();
    expect(next.meta.PLback.title).toBe("Back");
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLback")
    ).toBe(true);
  });

  it("does not seal the library when YouTube returns nothing", () => {
    const state = emptyState();
    const next = applyLibraryImport(state, []);
    expect(next).toBe(state);
    expect(next.prefs.libraryImported).toBeUndefined();
  });

  it("preserves video count when the import payload omits it", () => {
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

    const next = applyLibraryImport(state, [
      {
        playlistId: "PLkeep",
        title: "Keep Count",
        thumbnailUrl: "https://i.ytimg.com/new.jpg",
      },
    ]);

    expect(next.meta.PLkeep.videoCount).toBe(9);
    expect(next.meta.PLkeep.thumbnailUrl).toBe("https://i.ytimg.com/new.jpg");
    expect(next.meta.PLkeep.missing).toBeUndefined();
  });
});
