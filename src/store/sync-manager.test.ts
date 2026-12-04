import { describe, it, expect } from "vitest";
import type { ExtensionState, FolderNode, PlaylistNode } from "../types";
import {
  buildSyncStorageItems,
  compactForSync,
  parseSyncStorageItems,
  syncItemSize,
  SYNC_QUOTA_BYTES_PER_ITEM,
} from "./sync-manager";

function baseState(): ExtensionState {
  return {
    schemaVersion: 1,
    revision: 3,
    root: { type: "folder", id: "root", name: "Playlists", children: [] },
    meta: {},
    prefs: { libraryInjectEnabled: true },
  };
}

function largeLibrary(playlistCount: number): ExtensionState {
  const state = baseState();
  const children: PlaylistNode[] = [];
  for (let i = 0; i < playlistCount; i++) {
    const playlistId = `PL${String(i).padStart(32, "0")}`;
    children.push({
      type: "playlist",
      id: `node-${i}`,
      playlistId,
    });
    state.meta[playlistId] = {
      playlistId,
      title: `Playlist title number ${i} with extra padding text`,
      thumbnailUrl: `https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg?sqp=${i}`,
      videoCount: i,
      updatedAt: 1_700_000_000_000 + i,
    };
  }
  state.root = {
    type: "folder",
    id: "root",
    name: "Playlists",
    children,
  };
  return state;
}

describe("compactForSync", () => {
  it("strips thumbnail URLs", () => {
    const state = baseState();
    state.meta.PLabc = {
      playlistId: "PLabc",
      title: "A",
      thumbnailUrl: "https://example.com/t.jpg",
      updatedAt: 1,
    };
    const compact = compactForSync(state);
    expect(compact.meta.PLabc.thumbnailUrl).toBeUndefined();
    expect(compact.meta.PLabc.title).toBe("A");
  });
});

describe("sync chunking", () => {
  it("stores a small state as a single item", () => {
    const items = buildSyncStorageItems(baseState());
    expect(items.extensionState_chunkCount).toBe(0);
    expect(items.extensionState).toBeDefined();
    expect(
      syncItemSize("extensionState", items.extensionState)
    ).toBeLessThanOrEqual(SYNC_QUOTA_BYTES_PER_ITEM);
  });

  it("shards a large library so every item fits the per-item quota", () => {
    const state = largeLibrary(400);
    const items = buildSyncStorageItems(state);
    const chunkCount = items.extensionState_chunkCount as number;
    expect(chunkCount).toBeGreaterThan(0);
    expect(items.extensionState).toBeUndefined();

    for (const [key, value] of Object.entries(items)) {
      expect(syncItemSize(key, value)).toBeLessThanOrEqual(
        SYNC_QUOTA_BYTES_PER_ITEM
      );
    }

    const roundTrip = parseSyncStorageItems(items);
    expect(roundTrip?.revision).toBe(state.revision);
    expect(roundTrip?.root.children).toHaveLength(400);
  });

  it("round-trips nested folders through chunks", () => {
    const state = baseState();
    const nested: FolderNode = {
      type: "folder",
      id: "folder-a",
      name: "Nested",
      children: [
        { type: "playlist", id: "n1", playlistId: "PLone" },
        { type: "playlist", id: "n2", playlistId: "PLtwo" },
      ],
    };
    state.root.children = [nested];
    state.meta.PLone = {
      playlistId: "PLone",
      title: "One",
      updatedAt: 1,
    };
    state.meta.PLtwo = {
      playlistId: "PLtwo",
      title: "Two",
      updatedAt: 2,
    };

    const items = buildSyncStorageItems(state);
    const parsed = parseSyncStorageItems(items);
    expect(parsed?.root.children).toEqual(state.root.children);
  });
});
