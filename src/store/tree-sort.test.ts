import { describe, it, expect } from "vitest";
import { sortTreeChildren, sortUnfiledIds } from "./tree-sort";
import type { TreeNode } from "../types";

const meta = {
  PLa: { playlistId: "PLa", title: "Alpha", updatedAt: 100, videoCount: 5 },
  PLb: { playlistId: "PLb", title: "Beta", updatedAt: 300, videoCount: 10 },
  PLc: { playlistId: "PLc", title: "Gamma", updatedAt: 200, videoCount: 2 },
};

const children: TreeNode[] = [
  { type: "playlist", id: "n1", playlistId: "PLc" },
  { type: "folder", id: "f1", name: "Zebra", children: [] },
  { type: "playlist", id: "n2", playlistId: "PLa" },
  { type: "folder", id: "f2", name: "Apple", children: [] },
];

describe("sortTreeChildren", () => {
  it("returns original order in custom mode", () => {
    expect(sortTreeChildren(children, "custom", meta).map((c) => c.id)).toEqual([
      "n1",
      "f1",
      "n2",
      "f2",
    ]);
  });

  it("sorts folders before playlists by name", () => {
    const sorted = sortTreeChildren(children, "name", meta);
    expect(sorted.map((c) => (c.type === "folder" ? c.name : c.playlistId))).toEqual([
      "Apple",
      "Zebra",
      "PLa",
      "PLc",
    ]);
  });

  it("sorts by recently updated", () => {
    const playlists: TreeNode[] = [
      { type: "playlist", id: "n1", playlistId: "PLa" },
      { type: "playlist", id: "n2", playlistId: "PLb" },
      { type: "playlist", id: "n3", playlistId: "PLc" },
    ];
    const sorted = sortTreeChildren(playlists, "updated", meta);
    expect(sorted.map((c) => c.type === "playlist" && c.playlistId)).toEqual([
      "PLb",
      "PLc",
      "PLa",
    ]);
  });

  it("sorts by playlist size", () => {
    const playlists: TreeNode[] = [
      { type: "playlist", id: "n1", playlistId: "PLa" },
      { type: "playlist", id: "n2", playlistId: "PLb" },
      { type: "playlist", id: "n3", playlistId: "PLc" },
    ];
    const sorted = sortTreeChildren(playlists, "size", meta);
    expect(sorted.map((c) => c.type === "playlist" && c.playlistId)).toEqual([
      "PLb",
      "PLa",
      "PLc",
    ]);
  });
});

describe("sortUnfiledIds", () => {
  it("sorts unfiled playlists by title", () => {
    expect(sortUnfiledIds(["PLc", "PLa", "PLb"], "name", meta)).toEqual([
      "PLa",
      "PLb",
      "PLc",
    ]);
  });
});
