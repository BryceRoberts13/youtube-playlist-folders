import { describe, it, expect } from "vitest";
import { TreeStore } from "./tree-store";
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

describe("TreeStore", () => {
  it("creates folder under root", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    expect(folder.name).toBe("CS");
    expect(store.getState().root.children).toHaveLength(1);
  });

  it("moves playlist from unfiled into folder", () => {
    const state = emptyState();
    state.unfiled = ["PLabc"];
    const store = new TreeStore(state);
    const folder = store.createFolder("root", "CS");
    store.movePlaylistToFolder("PLabc", folder.id);
    expect(store.getState().unfiled).not.toContain("PLabc");
    const f = store.findFolder(folder.id)!;
    expect(f.children.some((c) => c.type === "playlist" && c.playlistId === "PLabc")).toBe(true);
  });

  it("rejects duplicate playlist in tree", () => {
    const state = emptyState();
    state.unfiled = ["PLabc"];
    const store = new TreeStore(state);
    const f1 = store.createFolder("root", "A");
    store.movePlaylistToFolder("PLabc", f1.id);
    const f2 = store.createFolder("root", "B");
    expect(() => store.movePlaylistToFolder("PLabc", f2.id)).toThrow(/duplicate/i);
  });

  it("deletes folder and moves playlists to unfiled", () => {
    const state = emptyState();
    state.unfiled = ["PLabc"];
    const store = new TreeStore(state);
    const folder = store.createFolder("root", "CS");
    store.movePlaylistToFolder("PLabc", folder.id);
    store.deleteFolder(folder.id);
    expect(store.getState().unfiled).toContain("PLabc");
    expect(store.findFolder(folder.id)).toBeNull();
  });
});
