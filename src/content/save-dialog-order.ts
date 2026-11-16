import { sortTreeChildren } from "../store/tree-sort";
import type { FolderNode, PlaylistMeta, SortMode, TreeNode } from "../types";

export type SaveDialogSegment =
  | {
      type: "folder-header";
      folderId: string;
      name: string;
      depth: number;
      parentFolderIds: string[];
    }
  | { type: "playlist"; playlistId: string; parentFolderIds: string[] };

/** Lower rank = more recently added to (YouTube's native save-dialog order). */
export type RecentPlaylistRanks = ReadonlyMap<string, number>;

export function normalizePlaylistIdForMeta(id: string): string {
  return id.startsWith("VL") ? id.slice(2) : id;
}

/** Build ranks from YouTube's native row order (index 0 = most recently added to). */
export function buildRecentPlaylistRanks(
  orderedPlaylistIds: readonly string[]
): Map<string, number> {
  const ranks = new Map<string, number>();
  for (let i = 0; i < orderedPlaylistIds.length; i++) {
    const normalized = normalizePlaylistIdForMeta(orderedPlaylistIds[i]);
    if (!ranks.has(normalized)) ranks.set(normalized, i);
  }
  return ranks;
}

function recentRank(playlistId: string, ranks: RecentPlaylistRanks): number {
  return ranks.get(normalizePlaylistIdForMeta(playlistId)) ?? Number.MAX_SAFE_INTEGER;
}

function folderHasPlaylists(folder: FolderNode): boolean {
  for (const child of folder.children) {
    if (child.type === "playlist") return true;
    if (folderHasPlaylists(child)) return true;
  }
  return false;
}

function sortChildrenForSaveDialog(
  children: TreeNode[],
  sortMode: SortMode,
  meta: Record<string, PlaylistMeta>,
  recentRanks?: RecentPlaylistRanks
): TreeNode[] {
  const sorted = sortTreeChildren(children, sortMode, meta);
  if (!recentRanks) return sorted;

  // Keep folder/playlist interleaving from the tree sort, but order playlist
  // siblings by YouTube's most-recently-added-to rank.
  const playlistsByRecent = sorted
    .filter((child): child is Extract<TreeNode, { type: "playlist" }> => child.type === "playlist")
    .sort(
      (a, b) =>
        recentRank(a.playlistId, recentRanks) - recentRank(b.playlistId, recentRanks)
    );
  let playlistIndex = 0;
  return sorted.map((child) => {
    if (child.type !== "playlist") return child;
    return playlistsByRecent[playlistIndex++];
  });
}

function walkFolder(
  folder: FolderNode,
  depth: number,
  sortMode: SortMode,
  meta: Record<string, PlaylistMeta>,
  segments: SaveDialogSegment[],
  parentFolderIds: readonly string[] = [],
  recentRanks?: RecentPlaylistRanks
): void {
  const children = sortChildrenForSaveDialog(
    folder.children,
    sortMode,
    meta,
    recentRanks
  );
  for (const child of children) {
    if (child.type === "folder") {
      if (!folderHasPlaylists(child)) continue;
      segments.push({
        type: "folder-header",
        folderId: child.id,
        name: child.name,
        depth,
        parentFolderIds: [...parentFolderIds],
      });
      walkFolder(child, depth + 1, sortMode, meta, segments, [
        ...parentFolderIds,
        child.id,
      ], recentRanks);
      continue;
    }
    segments.push({
      type: "playlist",
      playlistId: child.playlistId,
      parentFolderIds: [...parentFolderIds],
    });
  }
}

export function hasFolderStructure(root: FolderNode): boolean {
  return root.children.some((node) => node.type === "folder");
}

export function buildSaveDialogOrder(
  root: FolderNode,
  sortMode: SortMode,
  meta: Record<string, PlaylistMeta>,
  recentRanks?: RecentPlaylistRanks
): SaveDialogSegment[] {
  const segments: SaveDialogSegment[] = [];
  walkFolder(root, 0, sortMode, meta, segments, [], recentRanks);
  return segments;
}

export function resolvePlaylistMeta(
  meta: Record<string, PlaylistMeta>,
  playlistId: string
): PlaylistMeta {
  const direct = meta[playlistId];
  if (direct) return direct;

  const normalized = normalizePlaylistIdForMeta(playlistId);
  const normalizedEntry = meta[normalized];
  if (normalizedEntry) return normalizedEntry;

  const vlEntry = meta[`VL${normalized}`];
  if (vlEntry) return vlEntry;

  for (const [id, entry] of Object.entries(meta)) {
    if (normalizePlaylistIdForMeta(id) === normalized) return entry;
  }

  return { playlistId: normalized, title: playlistId, updatedAt: 0 };
}

export function buildTitleToPlaylistIdMap(
  meta: Record<string, PlaylistMeta>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const [playlistId, entry] of Object.entries(meta)) {
    const key = entry.title.trim().toLowerCase();
    if (!key) continue;
    const normalizedId = normalizePlaylistIdForMeta(playlistId);
    if (!map.has(key)) map.set(key, normalizedId);
  }
  return map;
}

export interface AddablePlaylistKeys {
  ids: Set<string>;
  titles: Set<string>;
}

export function isPlaylistAddableInSaveDialog(
  playlistId: string,
  meta: Record<string, PlaylistMeta>,
  addable: AddablePlaylistKeys
): boolean {
  const normalized = normalizePlaylistIdForMeta(playlistId);
  if (addable.ids.has(normalized)) return true;

  const title = resolvePlaylistMeta(meta, playlistId).title.trim().toLowerCase();
  return title.length > 0 && addable.titles.has(title);
}

/** Keep only playlists YouTube exposes as toggleable in the save dialog. */
export function filterSaveDialogOrder(
  order: SaveDialogSegment[],
  addable: AddablePlaylistKeys,
  meta: Record<string, PlaylistMeta>
): SaveDialogSegment[] {
  if (addable.ids.size === 0 && addable.titles.size === 0) return [];

  const visibleFolderIds = new Set<string>();
  for (const segment of order) {
    if (segment.type !== "playlist") continue;
    if (!isPlaylistAddableInSaveDialog(segment.playlistId, meta, addable)) continue;
    for (const folderId of segment.parentFolderIds) {
      visibleFolderIds.add(folderId);
    }
  }

  return order.filter((segment) => {
    if (segment.type === "playlist") {
      return isPlaylistAddableInSaveDialog(segment.playlistId, meta, addable);
    }
    return visibleFolderIds.has(segment.folderId);
  });
}
