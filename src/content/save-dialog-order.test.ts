import { describe, expect, it } from "vitest";
import {
  buildSaveDialogOrder,
  buildTitleToPlaylistIdMap,
  filterSaveDialogOrder,
  hasFolderStructure,
  normalizePlaylistIdForMeta,
  resolvePlaylistMeta,
} from "./save-dialog-order";
import type { FolderNode } from "../types";

const root: FolderNode = {
  type: "folder",
  id: "root",
  name: "Playlists",
  children: [
    {
      type: "folder",
      id: "f1",
      name: "Comedy",
      children: [
        { type: "playlist", id: "n1", playlistId: "PL_COMEDY_1" },
        { type: "playlist", id: "n2", playlistId: "PL_COMEDY_2" },
      ],
    },
    { type: "playlist", id: "n3", playlistId: "PL_ROOT" },
    {
      type: "folder",
      id: "f2",
      name: "Empty",
      children: [],
    },
  ],
};

const meta = {
  PL_COMEDY_1: { playlistId: "PL_COMEDY_1", title: "Standup", updatedAt: 1 },
  PL_COMEDY_2: { playlistId: "PL_COMEDY_2", title: "Skits", updatedAt: 2 },
  PL_ROOT: { playlistId: "PL_ROOT", title: "Misc", updatedAt: 3 },
  PL_UNFILED: { playlistId: "PL_UNFILED", title: "Loose", updatedAt: 4 },
};

describe("buildSaveDialogOrder", () => {
  it("orders playlists by folder with unfiled section last", () => {
    const order = buildSaveDialogOrder(root, ["PL_UNFILED"], "custom", meta);
    expect(order).toEqual([
      {
        type: "folder-header",
        folderId: "f1",
        name: "Comedy",
        depth: 0,
        parentFolderIds: [],
      },
      { type: "playlist", playlistId: "PL_COMEDY_1", parentFolderIds: ["f1"] },
      { type: "playlist", playlistId: "PL_COMEDY_2", parentFolderIds: ["f1"] },
      { type: "playlist", playlistId: "PL_ROOT", parentFolderIds: [] },
      {
        type: "folder-header",
        folderId: "__unfiled__",
        name: "Unfiled",
        depth: 0,
        parentFolderIds: [],
      },
      { type: "playlist", playlistId: "PL_UNFILED", parentFolderIds: ["__unfiled__"] },
    ]);
  });

  it("skips empty folders", () => {
    const order = buildSaveDialogOrder(root, [], "custom", meta);
    expect(order.some((s) => s.type === "folder-header" && s.name === "Empty")).toBe(
      false
    );
  });

  it("keeps parent folders correct for playlists after nested folders", () => {
    const nestedRoot: FolderNode = {
      type: "folder",
      id: "root",
      name: "Playlists",
      children: [
        {
          type: "folder",
          id: "f1",
          name: "Parent",
          children: [
            {
              type: "folder",
              id: "f2",
              name: "Child",
              children: [{ type: "playlist", id: "n1", playlistId: "PL_CHILD" }],
            },
            { type: "playlist", id: "n2", playlistId: "PL_PARENT" },
          ],
        },
      ],
    };
    const nestedMeta = {
      PL_CHILD: { playlistId: "PL_CHILD", title: "Child list", updatedAt: 1 },
      PL_PARENT: { playlistId: "PL_PARENT", title: "Parent list", updatedAt: 2 },
    };

    const order = buildSaveDialogOrder(nestedRoot, [], "custom", nestedMeta);
    expect(order).toEqual([
      {
        type: "folder-header",
        folderId: "f1",
        name: "Parent",
        depth: 0,
        parentFolderIds: [],
      },
      {
        type: "folder-header",
        folderId: "f2",
        name: "Child",
        depth: 1,
        parentFolderIds: ["f1"],
      },
      { type: "playlist", playlistId: "PL_CHILD", parentFolderIds: ["f1", "f2"] },
      { type: "playlist", playlistId: "PL_PARENT", parentFolderIds: ["f1"] },
    ]);
  });
});

describe("hasFolderStructure", () => {
  it("returns true when nested folders or unfiled exist", () => {
    expect(hasFolderStructure(root, [])).toBe(true);
    expect(
      hasFolderStructure(
        { type: "folder", id: "root", name: "Playlists", children: [] },
        ["PL_UNFILED"]
      )
    ).toBe(true);
  });

  it("returns false for flat root-only playlists", () => {
    expect(
      hasFolderStructure(
        {
          type: "folder",
          id: "root",
          name: "Playlists",
          children: [{ type: "playlist", id: "n1", playlistId: "PL1" }],
        },
        []
      )
    ).toBe(false);
  });
});

describe("buildTitleToPlaylistIdMap", () => {
  it("maps lowercase titles to playlist ids", () => {
    const map = buildTitleToPlaylistIdMap(meta);
    expect(map.get("standup")).toBe("PL_COMEDY_1");
  });
});

describe("resolvePlaylistMeta", () => {
  it("resolves meta across VL-prefixed ids", () => {
    const metaWithVl = {
      PL123: { playlistId: "PL123", title: "Archive List", updatedAt: 1 },
    };
    expect(resolvePlaylistMeta(metaWithVl, "VLPL123").title).toBe("Archive List");
    expect(resolvePlaylistMeta(metaWithVl, "PL123").title).toBe("Archive List");
  });

  it("returns a minimal entry when meta is missing", () => {
    expect(resolvePlaylistMeta({}, "PL_MISSING")).toEqual({
      playlistId: "PL_MISSING",
      title: "PL_MISSING",
      updatedAt: 0,
    });
  });
});

describe("normalizePlaylistIdForMeta", () => {
  it("strips VL prefix", () => {
    expect(normalizePlaylistIdForMeta("VLPL123")).toBe("PL123");
  });
});

describe("filterSaveDialogOrder", () => {
  it("keeps only playlists YouTube exposes as addable", () => {
    const order = buildSaveDialogOrder(root, ["PL_UNFILED"], "custom", meta);
    const filtered = filterSaveDialogOrder(
      order,
      {
        ids: new Set(["PL_COMEDY_1", "PL_ROOT"]),
        titles: new Set(["standup", "misc"]),
      },
      meta
    );

    expect(filtered).toEqual([
      {
        type: "folder-header",
        folderId: "f1",
        name: "Comedy",
        depth: 0,
        parentFolderIds: [],
      },
      { type: "playlist", playlistId: "PL_COMEDY_1", parentFolderIds: ["f1"] },
      { type: "playlist", playlistId: "PL_ROOT", parentFolderIds: [] },
    ]);
  });

  it("drops folder headers when no addable playlists remain inside", () => {
    const order = buildSaveDialogOrder(root, [], "custom", meta);
    const filtered = filterSaveDialogOrder(
      order,
      { ids: new Set(["PL_ROOT"]), titles: new Set(["misc"]) },
      meta
    );

    expect(filtered).toEqual([
      { type: "playlist", playlistId: "PL_ROOT", parentFolderIds: [] },
    ]);
  });

  it("returns an empty list when nothing is addable", () => {
    const order = buildSaveDialogOrder(root, ["PL_UNFILED"], "custom", meta);
    expect(filterSaveDialogOrder(order, { ids: new Set(), titles: new Set() }, meta)).toEqual(
      []
    );
  });
});
