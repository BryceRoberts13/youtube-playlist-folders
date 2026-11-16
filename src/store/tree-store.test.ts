import { describe, it, expect } from "vitest";
import { TreeStore, migrateUnfiledToRoot } from "./tree-store";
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

describe("TreeStore", () => {
  it("creates folder under root", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    expect(folder.name).toBe("CS");
    expect(store.getState().root.children).toHaveLength(1);
  });

  it("places a new playlist into a folder", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.movePlaylistToFolder("PLabc", folder.id);
    const f = store.findFolder(folder.id)!;
    expect(f.children.some((c) => c.type === "playlist" && c.playlistId === "PLabc")).toBe(true);
  });

  it("rejects duplicate playlist in tree", () => {
    const store = new TreeStore(emptyState());
    const f1 = store.createFolder("root", "A");
    store.movePlaylistToFolder("PLabc", f1.id);
    const f2 = store.createFolder("root", "B");
    expect(() => store.movePlaylistToFolder("PLabc", f2.id)).toThrow(/duplicate/i);
  });

  it("deletes folder and moves playlists to root", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.movePlaylistToFolder("PLabc", folder.id);
    store.deleteFolder(folder.id);
    const next = store.getState();
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLabc")
    ).toBe(true);
    expect(store.findFolder(folder.id)).toBeNull();
  });

  it("movePlaylist places a new playlist into a folder", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.movePlaylist("PLabc", folder.id);
    const f = store.findFolder(folder.id)!;
    expect(f.children.some((c) => c.type === "playlist" && c.playlistId === "PLabc")).toBe(true);
  });

  it("movePlaylist reparents between folders", () => {
    const store = new TreeStore(emptyState());
    const f1 = store.createFolder("root", "A");
    const f2 = store.createFolder("root", "B");
    store.movePlaylist("PLabc", f1.id);
    store.movePlaylist("PLabc", f2.id);
    const folderA = store.findFolder(f1.id)!;
    const folderB = store.findFolder(f2.id)!;
    expect(folderA.children.some((c) => c.type === "playlist" && c.playlistId === "PLabc")).toBe(false);
    expect(folderB.children.some((c) => c.type === "playlist" && c.playlistId === "PLabc")).toBe(true);
  });

  it("moveFolder reparents between folders", () => {
    const store = new TreeStore(emptyState());
    const f1 = store.createFolder("root", "A");
    const f2 = store.createFolder("root", "B");
    const nested = store.createFolder(f1.id, "Nested");
    store.moveFolder(nested.id, f2.id);
    const folderA = store.findFolder(f1.id)!;
    const folderB = store.findFolder(f2.id)!;
    expect(folderA.children.some((c) => c.type === "folder" && c.id === nested.id)).toBe(false);
    expect(folderB.children.some((c) => c.type === "folder" && c.id === nested.id)).toBe(true);
  });

  it("moveFolder no-ops when dropping on current parent", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    const before = store.getState().revision;
    store.moveFolder(folder.id, "root");
    expect(store.getState().revision).toBe(before);
  });

  it("moveFolder rejects moving into descendant", () => {
    const store = new TreeStore(emptyState());
    const parent = store.createFolder("root", "Parent");
    const child = store.createFolder(parent.id, "Child");
    expect(() => store.moveFolder(parent.id, child.id)).toThrow(/descendant/i);
  });

  it("movePlaylist no-ops when dropping on current folder", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.movePlaylist("PLabc", folder.id);
    const before = store.getState().revision;
    store.movePlaylist("PLabc", folder.id);
    expect(store.getState().revision).toBe(before);
    const f = store.findFolder(folder.id)!;
    expect(f.children.filter((c) => c.type === "playlist" && c.playlistId === "PLabc")).toHaveLength(1);
  });

  it("migrateUnfiledToRoot files legacy unfiled playlists into root", () => {
    const state = {
      ...emptyState(),
      unfiled: ["PLone", "PLtwo"],
    };
    state.meta.PLone = { playlistId: "PLone", title: "One", updatedAt: 1 };
    state.meta.PLtwo = { playlistId: "PLtwo", title: "Two", updatedAt: 1 };

    const next = migrateUnfiledToRoot(state);

    expect(next).not.toHaveProperty("unfiled");
    expect(
      next.root.children.filter((c) => c.type === "playlist").map((c) => c.playlistId)
    ).toEqual(["PLone", "PLtwo"]);
    expect(next.revision).toBe(1);
  });

  it("migrateUnfiledToRoot leaves state without a legacy list unchanged", () => {
    const state = emptyState();
    expect(migrateUnfiledToRoot(state)).toBe(state);
  });

  it("migrateUnfiledToRoot strips an empty legacy list without filing playlists", () => {
    const state = { ...emptyState(), unfiled: [] as string[] };
    const next = migrateUnfiledToRoot(state);
    expect(next).not.toHaveProperty("unfiled");
    expect(next.root.children).toEqual([]);
    expect(next.revision).toBe(0);
  });

  it("removePlaylistFromTree drops the playlist and its metadata", () => {
    const state = emptyState();
    state.root.children.push({ type: "playlist", id: "n1", playlistId: "PLgone" });
    state.meta.PLgone = {
      playlistId: "PLgone",
      title: "Gone",
      updatedAt: 1,
      missing: true,
    };
    const store = new TreeStore(state);
    store.removePlaylistFromTree("PLgone");
    const next = store.getState();
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLgone")
    ).toBe(false);
    expect(next.meta.PLgone).toBeUndefined();
  });

  it("movePlaylist reorders within same folder", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.movePlaylist("PLa", folder.id);
    store.movePlaylist("PLb", folder.id);
    store.movePlaylist("PLc", folder.id);

    store.movePlaylist("PLa", folder.id, 3);

    const f = store.findFolder(folder.id)!;
    expect(
      f.children.filter((c) => c.type === "playlist").map((c) => c.playlistId)
    ).toEqual(["PLb", "PLc", "PLa"]);
  });

  it("movePlaylist moves first item one slot down via insert-after index", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.movePlaylist("PLa", folder.id);
    store.movePlaylist("PLb", folder.id);
    store.movePlaylist("PLc", folder.id);

    // Dropping on B's "after" half → insert before index 2 (after B).
    store.movePlaylist("PLa", folder.id, 2);

    const f = store.findFolder(folder.id)!;
    expect(
      f.children.filter((c) => c.type === "playlist").map((c) => c.playlistId)
    ).toEqual(["PLb", "PLa", "PLc"]);
  });

  it("movePlaylist inserts at index in target folder", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.movePlaylist("PLb", folder.id);
    store.movePlaylist("PLa", folder.id, 0);

    const f = store.findFolder(folder.id)!;
    expect(
      f.children.filter((c) => c.type === "playlist").map((c) => c.playlistId)
    ).toEqual(["PLa", "PLb"]);
  });

  it("moveFolder reorders among siblings", () => {
    const store = new TreeStore(emptyState());
    const a = store.createFolder("root", "A");
    const b = store.createFolder("root", "B");
    const c = store.createFolder("root", "C");

    store.moveFolder(c.id, "root", 0);

    const names = store
      .getState()
      .root.children.filter((n) => n.type === "folder")
      .map((n) => n.name);
    expect(names).toEqual(["C", "A", "B"]);
  });

  it("moveFolder inserts between playlists", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "Music");
    store.movePlaylist("PLa", "root");
    store.movePlaylist("PLb", "root");

    store.moveFolder(folder.id, "root", 2);

    const children = store.getState().root.children;
    expect(children.map((c) => (c.type === "folder" ? c.name : c.playlistId))).toEqual([
      "PLa",
      "Music",
      "PLb",
    ]);
  });

  it("movePlaylist inserts between folders", () => {
    const store = new TreeStore(emptyState());
    const a = store.createFolder("root", "A");
    const b = store.createFolder("root", "B");

    store.movePlaylist("PLa", "root", 1);

    const children = store.getState().root.children;
    expect(children.map((c) => (c.type === "folder" ? c.name : c.playlistId))).toEqual([
      "A",
      "PLa",
      "B",
    ]);
  });

  it("fileNewPlaylist with null folderId files into root and upserts meta", () => {
    const store = new TreeStore(emptyState());
    store.fileNewPlaylist("PLnew", null, { title: "Fresh" });
    const next = store.getState();
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLnew")
    ).toBe(true);
    expect(next.meta.PLnew?.title).toBe("Fresh");
    expect(next.meta.PLnew?.videoCount).toBe(0);
  });

  it("fileNewPlaylist with folderId places playlist in that folder", () => {
    const store = new TreeStore(emptyState());
    const folder = store.createFolder("root", "CS");
    store.fileNewPlaylist("PLnew", folder.id, { title: "Algos" });
    const next = store.getState();
    const f = store.findFolder(folder.id)!;
    expect(f.children.some((c) => c.type === "playlist" && c.playlistId === "PLnew")).toBe(
      true
    );
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLnew")
    ).toBe(false);
    expect(next.meta.PLnew?.title).toBe("Algos");
  });

  it("fileNewPlaylist with unknown folderId files into root", () => {
    const store = new TreeStore(emptyState());
    store.fileNewPlaylist("PLnew", "missing", { title: "X" });
    const next = store.getState();
    expect(
      next.root.children.some((c) => c.type === "playlist" && c.playlistId === "PLnew")
    ).toBe(true);
  });
});
