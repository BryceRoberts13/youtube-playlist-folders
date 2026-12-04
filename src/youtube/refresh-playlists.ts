import { loadState, saveState } from "../store/sync-manager";
import {
  collectTreePlaylistIds,
  filePlaylistInRoot,
} from "../store/tree-store";
import type { ExtensionState, PlaylistMeta } from "../types";
import {
  fetchUserPlaylistsFromApi,
  toMeta,
  type ParsedPlaylist,
} from "./innertube-client";

function omitMissing(entry: PlaylistMeta): PlaylistMeta {
  if (!entry.missing) return entry;
  const { missing: _missing, ...rest } = entry;
  return rest;
}

/**
 * One-time import. Files YouTube playlist ids that are not already in the tree
 * into the root, refreshes display meta, and seals membership.
 * A later call is a no-op once `prefs.libraryImported` is set.
 * An empty payload does not seal the library.
 */
export function applyLibraryImport(
  state: ExtensionState,
  parsed: ParsedPlaylist[]
): ExtensionState {
  if (state.prefs.libraryImported) return state;
  if (parsed.length === 0) return state;

  const next: ExtensionState = structuredClone(state);
  for (const [id, entry] of Object.entries(next.meta)) {
    next.meta[id] = omitMissing(entry);
  }

  const incomingMeta = toMeta(parsed);
  const treePlaylistIds = collectTreePlaylistIds(next.root);

  for (const id of Object.keys(incomingMeta)) {
    const existing = next.meta[id];
    const incoming = incomingMeta[id];
    const merged: PlaylistMeta = {
      playlistId: id,
      title: incoming.title || existing?.title || id,
      updatedAt: incoming.updatedAt,
      videoCount: incoming.videoCount ?? existing?.videoCount,
      thumbnailUrl: incoming.thumbnailUrl ?? existing?.thumbnailUrl,
    };
    const unchanged =
      existing &&
      existing.title === merged.title &&
      existing.videoCount === merged.videoCount &&
      existing.thumbnailUrl === merged.thumbnailUrl;
    if (!unchanged) next.meta[id] = merged;

    if (!treePlaylistIds.has(id)) {
      if (filePlaylistInRoot(next, id)) treePlaylistIds.add(id);
    }
  }

  next.prefs = { ...next.prefs, libraryImported: true };
  next.revision += 1;
  return next;
}

let importInFlight: Promise<void> | null = null;

async function performLibraryImport(): Promise<void> {
  const initial = await loadState();
  if (initial.prefs.libraryImported) return;

  const parsed = await fetchUserPlaylistsFromApi();
  if (parsed.length === 0) {
    throw new Error("YouTube returned no playlists");
  }

  const latest = await loadState();
  if (latest.prefs.libraryImported) return;
  const next = applyLibraryImport(latest, parsed);
  if (next !== latest) await saveState(next);
}

/** Import YouTube's library once. Later calls keep the saved playlist ids. */
export function importLibraryOnce(): Promise<void> {
  if (importInFlight) return importInFlight;
  importInFlight = performLibraryImport().finally(() => {
    importInFlight = null;
  });
  return importInFlight;
}
