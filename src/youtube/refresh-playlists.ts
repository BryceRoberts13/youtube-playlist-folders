import { loadState, saveState } from "../store/sync-manager";
import type { ExtensionState, FolderNode, PlaylistMeta } from "../types";
import {
  fetchUserPlaylists,
  toMeta,
  type ParsedPlaylist,
} from "./innertube-client";

export function collectTreePlaylistIds(root: FolderNode): Set<string> {
  const ids = new Set<string>();
  const walk = (folder: FolderNode) => {
    for (const child of folder.children) {
      if (child.type === "playlist") ids.add(child.playlistId);
      if (child.type === "folder") walk(child);
    }
  };
  walk(root);
  return ids;
}

export function applyPlaylistRefresh(
  state: ExtensionState,
  parsed: ParsedPlaylist[]
): ExtensionState {
  const next: ExtensionState = structuredClone(state);
  const incomingMeta = toMeta(parsed);
  const fetchedIds = new Set(Object.keys(incomingMeta));
  const treePlaylistIds = collectTreePlaylistIds(next.root);
  let changed = false;

  for (const id of fetchedIds) {
    const existing = next.meta[id];
    const incoming: PlaylistMeta = { ...incomingMeta[id], missing: false };
    if (
      !existing ||
      existing.title !== incoming.title ||
      existing.videoCount !== incoming.videoCount ||
      existing.thumbnailUrl !== incoming.thumbnailUrl ||
      existing.missing
    ) {
      next.meta[id] = incoming;
      changed = true;
    }
    if (!treePlaylistIds.has(id) && !next.unfiled.includes(id)) {
      next.unfiled.push(id);
      changed = true;
    }
  }

  for (const id of treePlaylistIds) {
    if (fetchedIds.has(id)) continue;
    const existing = next.meta[id];
    if (existing?.missing) continue;
    next.meta[id] = {
      ...(existing ?? { playlistId: id, title: id, updatedAt: Date.now() }),
      missing: true,
    };
    changed = true;
  }

  return changed ? next : state;
}

export async function refreshPlaylists(): Promise<void> {
  const state = await loadState();
  try {
    const parsed = await fetchUserPlaylists();
    const next = applyPlaylistRefresh(state, parsed);
    if (next !== state) {
      await saveState(next);
    }
  } catch (err) {
    console.warn("[ypf] failed to refresh playlists", err);
    throw err;
  }
}
