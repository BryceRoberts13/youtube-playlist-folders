import { sortTreeChildren, sortUnfiledIds } from "../store/tree-sort";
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

function folderHasPlaylists(folder: FolderNode): boolean {
  for (const child of folder.children) {
    if (child.type === "playlist") return true;
    if (folderHasPlaylists(child)) return true;
  }
  return false;
}

function walkFolder(
  folder: FolderNode,
  depth: number,
  sortMode: SortMode,
  meta: Record<string, PlaylistMeta>,
  segments: SaveDialogSegment[],
  parentFolderIds: readonly string[] = []
): void {
  const children = sortTreeChildren(folder.children, sortMode, meta);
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
      ]);
      continue;
    }
    segments.push({
      type: "playlist",
      playlistId: child.playlistId,
      parentFolderIds: [...parentFolderIds],
    });
  }
}

export function hasFolderStructure(root: FolderNode, unfiled: string[]): boolean {
  return root.children.some((node) => node.type === "folder") || unfiled.length > 0;
}

export function buildSaveDialogOrder(
  root: FolderNode,
  unfiled: string[],
  sortMode: SortMode,
  meta: Record<string, PlaylistMeta>
): SaveDialogSegment[] {
  const segments: SaveDialogSegment[] = [];
  walkFolder(root, 0, sortMode, meta, segments);

  const sortedUnfiled = sortUnfiledIds(unfiled, sortMode, meta);
  if (sortedUnfiled.length > 0) {
    segments.push({
      type: "folder-header",
      folderId: "__unfiled__",
      name: "Unfiled",
      depth: 0,
      parentFolderIds: [],
    });
    for (const playlistId of sortedUnfiled) {
      segments.push({
        type: "playlist",
        playlistId,
        parentFolderIds: ["__unfiled__"],
      });
    }
  }

  return segments;
}

export function normalizePlaylistIdForMeta(id: string): string {
  return id.startsWith("VL") ? id.slice(2) : id;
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
