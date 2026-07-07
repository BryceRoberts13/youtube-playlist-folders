import type { PlaylistMeta } from "../types";

export const INNERTUBE_CONTEXT = {
  client: {
    clientName: "WEB",
    clientVersion: "2.20250101.00.00",
    hl: "en",
    gl: "US",
  },
};

export interface ParsedPlaylist {
  playlistId: string;
  title: string;
  videoCount?: number;
  thumbnailUrl?: string;
}

export function parsePlaylistBrowseResponse(data: unknown): ParsedPlaylist[] {
  const results: ParsedPlaylist[] = [];
  const walk = (obj: unknown): void => {
    if (!obj || typeof obj !== "object") return;
    const record = obj as Record<string, unknown>;
    if ("gridPlaylistRenderer" in record) {
      const r = record.gridPlaylistRenderer as Record<string, unknown>;
      const playlistId = r.playlistId as string;
      const titleObj = r.title as { simpleText?: string } | undefined;
      const countObj = r.videoCountText as { simpleText?: string } | undefined;
      const thumb = r.thumbnail as { thumbnails?: { url: string }[] } | undefined;
      const countMatch = countObj?.simpleText?.match(/(\d+)/);
      results.push({
        playlistId,
        title: titleObj?.simpleText ?? "Untitled",
        videoCount: countMatch ? parseInt(countMatch[1], 10) : undefined,
        thumbnailUrl: thumb?.thumbnails?.[0]?.url,
      });
      return;
    }
    for (const value of Object.values(record)) {
      if (Array.isArray(value)) value.forEach(walk);
      else walk(value);
    }
  };
  walk(data);
  return results;
}

export async function fetchUserPlaylists(): Promise<ParsedPlaylist[]> {
  const res = await fetch("/youtubei/v1/browse?prettyPrint=false", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      context: INNERTUBE_CONTEXT,
      browseId: "FEplaylist_aggregation",
    }),
    credentials: "include",
  });
  if (!res.ok) throw new Error(`innertube browse failed: ${res.status}`);
  const data = await res.json();
  return parsePlaylistBrowseResponse(data);
}

export function toMeta(parsed: ParsedPlaylist[]): Record<string, PlaylistMeta> {
  const now = Date.now();
  const meta: Record<string, PlaylistMeta> = {};
  for (const p of parsed) {
    meta[p.playlistId] = {
      playlistId: p.playlistId,
      title: p.title,
      thumbnailUrl: p.thumbnailUrl,
      videoCount: p.videoCount,
      updatedAt: now,
    };
  }
  return meta;
}
