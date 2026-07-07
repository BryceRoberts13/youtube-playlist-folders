import type { ExtensionState, FolderNode } from "../types";

export interface SearchEntry {
  playlistId: string;
  title: string;
  breadcrumb: string;
}

function walkFolder(
  folder: FolderNode,
  path: string[],
  entries: SearchEntry[],
  meta: ExtensionState["meta"]
): void {
  const nextPath = folder.id === "root" ? path : [...path, folder.name];
  for (const child of folder.children) {
    if (child.type === "playlist") {
      const m = meta[child.playlistId];
      entries.push({
        playlistId: child.playlistId,
        title: m?.title ?? child.playlistId,
        breadcrumb: nextPath.join(" / ") || "Playlists",
      });
    } else {
      walkFolder(child, nextPath, entries, meta);
    }
  }
}

export function buildSearchIndex(state: ExtensionState): SearchEntry[] {
  const entries: SearchEntry[] = [];
  walkFolder(state.root, [], entries, state.meta);
  for (const pid of state.unfiled) {
    const m = state.meta[pid];
    entries.push({
      playlistId: pid,
      title: m?.title ?? pid,
      breadcrumb: "Unfiled",
    });
  }
  return entries;
}

function score(query: string, text: string): number {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (t.includes(q)) return q.length / t.length;
  return 0;
}

export function searchPlaylists(
  index: SearchEntry[],
  query: string,
  limit = 20
): SearchEntry[] {
  if (!query.trim()) return index.slice(0, limit);
  return index
    .map((e) => ({
      entry: e,
      s: Math.max(score(query, e.title), score(query, e.breadcrumb) * 0.5),
    }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.entry);
}
