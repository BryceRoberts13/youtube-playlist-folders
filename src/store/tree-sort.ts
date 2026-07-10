import type { FolderNode, PlaylistMeta, PlaylistNode, SortMode, TreeNode } from "../types";

function compareStrings(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

function folderSortKey(node: FolderNode): string {
  return node.name;
}

function playlistSortKey(node: PlaylistNode, meta: Record<string, PlaylistMeta>): string {
  return meta[node.playlistId]?.title ?? node.playlistId;
}

function playlistUpdatedAt(node: PlaylistNode, meta: Record<string, PlaylistMeta>): number {
  return meta[node.playlistId]?.updatedAt ?? 0;
}

function playlistSize(node: PlaylistNode, meta: Record<string, PlaylistMeta>): number {
  return meta[node.playlistId]?.videoCount ?? 0;
}

function compareNodes(
  a: TreeNode,
  b: TreeNode,
  mode: SortMode,
  meta: Record<string, PlaylistMeta>
): number {
  if (a.type === "folder" && b.type !== "folder") return -1;
  if (a.type !== "folder" && b.type === "folder") return 1;

  if (mode === "name") {
    const aKey = a.type === "folder" ? folderSortKey(a) : playlistSortKey(a, meta);
    const bKey = b.type === "folder" ? folderSortKey(b) : playlistSortKey(b, meta);
    return compareStrings(aKey, bKey);
  }

  if (mode === "updated") {
    const aTime = a.type === "folder" ? 0 : playlistUpdatedAt(a, meta);
    const bTime = b.type === "folder" ? 0 : playlistUpdatedAt(b, meta);
    return bTime - aTime;
  }

  if (mode === "size") {
    const aSize = a.type === "folder" ? 0 : playlistSize(a, meta);
    const bSize = b.type === "folder" ? 0 : playlistSize(b, meta);
    return bSize - aSize;
  }

  return 0;
}

export function sortTreeChildren(
  children: TreeNode[],
  mode: SortMode,
  meta: Record<string, PlaylistMeta>
): TreeNode[] {
  if (mode === "custom") return children;
  return [...children].sort((a, b) => compareNodes(a, b, mode, meta));
}

export function sortUnfiledIds(
  ids: string[],
  mode: SortMode,
  meta: Record<string, PlaylistMeta>
): string[] {
  if (mode === "custom") return ids;
  return [...ids].sort((a, b) => {
    if (mode === "name") {
      return compareStrings(meta[a]?.title ?? a, meta[b]?.title ?? b);
    }
    if (mode === "updated") {
      return (meta[b]?.updatedAt ?? 0) - (meta[a]?.updatedAt ?? 0);
    }
    if (mode === "size") {
      return (meta[b]?.videoCount ?? 0) - (meta[a]?.videoCount ?? 0);
    }
    return 0;
  });
}

export const SORT_MODE_LABELS: Record<SortMode, string> = {
  custom: "Custom order",
  name: "Name (A–Z)",
  updated: "Recently updated",
  size: "Playlist size",
};
