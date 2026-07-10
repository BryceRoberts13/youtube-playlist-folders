import { loadState, saveState } from "../store/sync-manager";
import {
  collectTreePlaylistIds,
  filePlaylistInRoot,
} from "../store/tree-store";
import type { ExtensionState, PlaylistMeta } from "../types";
import {
  fetchUserPlaylists,
  toMeta,
  type ParsedPlaylist,
} from "./innertube-client";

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
    const incoming: PlaylistMeta = {
      ...incomingMeta[id],
      missing: false,
      videoCount: incomingMeta[id].videoCount ?? existing?.videoCount,
      thumbnailUrl: incomingMeta[id].thumbnailUrl ?? existing?.thumbnailUrl,
    };
    const gainedVideoCount =
      existing?.videoCount === undefined && incoming.videoCount !== undefined;
    if (
      !existing ||
      gainedVideoCount ||
      existing.title !== incoming.title ||
      existing.videoCount !== incoming.videoCount ||
      existing.thumbnailUrl !== incoming.thumbnailUrl ||
      existing.missing
    ) {
      next.meta[id] = incoming;
      changed = true;
    }
    if (!treePlaylistIds.has(id) && !next.unfiled.includes(id)) {
      if (filePlaylistInRoot(next, id)) {
        treePlaylistIds.add(id);
        changed = true;
      }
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
  const hasCachedLibrary = Object.keys(state.meta).length > 0;

  try {
    const parsed = await fetchUserPlaylists();
    if (parsed.length === 0) {
      if (hasCachedLibrary) {
        console.warn("[ypf] sync returned no playlists, keeping cached library");
        return;
      }
      return;
    }

    const next = applyPlaylistRefresh(state, parsed);
    if (next !== state) {
      await saveState(next);
    }
  } catch (err) {
    if (hasCachedLibrary) {
      console.warn("[ypf] playlist sync failed, using cached library", err);
      return;
    }
    console.warn("[ypf] failed to refresh playlists", err);
    throw err;
  }
}
