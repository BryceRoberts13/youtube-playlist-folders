import type { PlaylistMeta } from "../types";
import { readYtCfgFromDom } from "./innertube-auth";

export const INNERTUBE_CONTEXT = {
  client: {
    clientName: "WEB",
    clientVersion: "2.20260623.01.00",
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

function readText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record.simpleText === "string") return record.simpleText;
  if (typeof record.content === "string") return record.content;
  const runs = record.runs;
  if (Array.isArray(runs) && runs.length > 0) {
    const joined = runs
      .map((run) => {
        if (!run || typeof run !== "object") return "";
        const text = (run as { text?: string }).text;
        return typeof text === "string" ? text : "";
      })
      .join("");
    return joined || undefined;
  }
  return undefined;
}

function parseVideoCount(text: string | undefined): number | undefined {
  if (!text) return undefined;
  const match = text.match(/(\d[\d,]*)/);
  if (!match?.[1]) return undefined;
  return parseInt(match[1].replace(/,/g, ""), 10);
}

function isPlaylistCountLabel(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.endsWith("video") ||
    lower.endsWith("videos") ||
    lower.endsWith("episode") ||
    lower.endsWith("episodes") ||
    lower.endsWith("lesson") ||
    lower.endsWith("lessons")
  );
}

function readThumbnailUrl(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const sources = record.sources as { url?: string }[] | undefined;
  if (sources?.[0]?.url) return sources[0].url;
  const thumbnails = record.thumbnails as { url?: string }[] | undefined;
  return thumbnails?.[0]?.url;
}

function normalizePlaylistId(id: string): string {
  return id.startsWith("VL") ? id.slice(2) : id;
}

function pushPlaylist(
  results: ParsedPlaylist[],
  seen: Set<string>,
  playlist: ParsedPlaylist
): void {
  const playlistId = normalizePlaylistId(playlist.playlistId);
  if (!playlistId || seen.has(playlistId)) return;
  seen.add(playlistId);
  results.push({ ...playlist, playlistId });
}

function readVideoCountFromOverlays(value: unknown): number | undefined {
  if (!Array.isArray(value)) return undefined;
  for (const overlay of value) {
    if (!overlay || typeof overlay !== "object") continue;
    const record = overlay as Record<string, unknown>;
    const sidePanel = record.thumbnailOverlaySidePanelRenderer as
      | Record<string, unknown>
      | undefined;
    const count = parseVideoCount(readText(sidePanel?.text));
    if (count !== undefined) return count;
  }
  return undefined;
}

function readThumbnailViewModel(
  contentImage: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  const collectionThumb = contentImage?.collectionThumbnailViewModel as
    | Record<string, unknown>
    | undefined;
  const primaryThumb = collectionThumb?.primaryThumbnail as
    | Record<string, unknown>
    | undefined;
  const fromCollection = primaryThumb?.thumbnailViewModel as
    | Record<string, unknown>
    | undefined;
  if (fromCollection) return fromCollection;
  return contentImage?.thumbnailViewModel as Record<string, unknown> | undefined;
}

function readVideoCountFromThumbnailBadges(
  thumbnailViewModel: Record<string, unknown> | undefined
): number | undefined {
  const overlays = thumbnailViewModel?.overlays;
  if (!Array.isArray(overlays)) return undefined;

  for (const overlay of overlays) {
    if (!overlay || typeof overlay !== "object") continue;
    const record = overlay as Record<string, unknown>;
    const badgeOverlay = record.thumbnailOverlayBadgeViewModel as
      | Record<string, unknown>
      | undefined;
    const badges = badgeOverlay?.thumbnailBadges;
    if (!Array.isArray(badges)) continue;

    for (const badge of badges) {
      if (!badge || typeof badge !== "object") continue;
      const badgeVm = (badge as Record<string, unknown>)
        .thumbnailBadgeViewModel as Record<string, unknown> | undefined;
      const text = readText(badgeVm?.text);
      if (!text || !isPlaylistCountLabel(text)) continue;
      const count = parseVideoCount(text);
      if (count !== undefined) return count;
    }
  }

  return undefined;
}

function parseLockupViewModel(
  record: Record<string, unknown>
): ParsedPlaylist | null {
  const contentType = record.contentType;
  if (contentType !== "LOCKUP_CONTENT_TYPE_PLAYLIST") return null;

  const playlistId = record.contentId;
  if (typeof playlistId !== "string" || !playlistId) return null;

  const metadata = record.metadata as Record<string, unknown> | undefined;
  const lockupMeta = metadata?.lockupMetadataViewModel as
    | Record<string, unknown>
    | undefined;
  const title = readText(lockupMeta?.title) ?? "Untitled";

  let videoCount: number | undefined;
  const contentMeta = lockupMeta?.metadata as
    | Record<string, unknown>
    | undefined;
  const contentMetaView = contentMeta?.contentMetadataViewModel as
    | Record<string, unknown>
    | undefined;
  const rows = contentMetaView?.metadataRows as unknown[] | undefined;
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const parts = (row as Record<string, unknown>).metadataParts as
        | unknown[]
        | undefined;
      if (!Array.isArray(parts)) continue;
      for (const part of parts) {
        const text = readText(
          (part as Record<string, unknown> | undefined)?.text
        );
        const count = parseVideoCount(text);
        if (count !== undefined) {
          videoCount = count;
          break;
        }
      }
      if (videoCount !== undefined) break;
    }
  }

  const contentImage = record.contentImage as Record<string, unknown> | undefined;
  const thumbnailViewModel = readThumbnailViewModel(contentImage);

  if (videoCount === undefined) {
    videoCount = readVideoCountFromThumbnailBadges(thumbnailViewModel);
  }
  if (videoCount === undefined) {
    videoCount = readVideoCountFromOverlays(record.thumbnailOverlays);
  }
  if (videoCount === undefined) {
    videoCount = readVideoCountFromOverlays(contentImage?.thumbnailOverlays);
  }
  if (videoCount === undefined) {
    videoCount = readVideoCountFromOverlays(thumbnailViewModel?.overlays);
  }

  const thumbnailUrl =
    readThumbnailUrl(thumbnailViewModel?.image) ??
    readThumbnailUrl(record.thumbnail);

  return { playlistId, title, videoCount, thumbnailUrl };
}

export function parsePlaylistBrowseResponse(data: unknown): ParsedPlaylist[] {
  const results: ParsedPlaylist[] = [];
  const seen = new Set<string>();

  const walk = (obj: unknown): void => {
    if (!obj || typeof obj !== "object") return;
    const record = obj as Record<string, unknown>;

    if ("gridPlaylistRenderer" in record) {
      const r = record.gridPlaylistRenderer as Record<string, unknown>;
      const playlistId = r.playlistId as string;
      pushPlaylist(results, seen, {
        playlistId,
        title: readText(r.title) ?? "Untitled",
        videoCount: parseVideoCount(readText(r.videoCountText ?? r.thumbnailText)),
        thumbnailUrl: readThumbnailUrl(r.thumbnail),
      });
      return;
    }

    if ("lockupViewModel" in record) {
      const parsed = parseLockupViewModel(
        record.lockupViewModel as Record<string, unknown>
      );
      if (parsed) pushPlaylist(results, seen, parsed);
      return;
    }

    if ("playlistListItemRenderer" in record) {
      const r = record.playlistListItemRenderer as Record<string, unknown>;
      pushPlaylist(results, seen, {
        playlistId: r.playlistId as string,
        title: readText(r.title) ?? "Untitled",
        videoCount: parseVideoCount(readText(r.videoCountText)),
        thumbnailUrl: readThumbnailUrl(r.thumbnail),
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

function extractJsonAfter(text: string, marker: string): unknown | null {
  const markerIdx = text.indexOf(marker);
  if (markerIdx === -1) return null;
  const braceStart = text.indexOf("{", markerIdx);
  if (braceStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = braceStart; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(braceStart, i + 1));
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

function scrapePlaylistsFromDom(): ParsedPlaylist[] {
  if (typeof document === "undefined") return [];

  const results: ParsedPlaylist[] = [];
  const seen = new Set<string>();

  for (const el of document.querySelectorAll(
    "ytd-grid-playlist-renderer, ytd-playlist-renderer"
  )) {
    const link = el.querySelector("a[href*='list=']");
    const href = link?.getAttribute("href") ?? "";
    const match = href.match(/list=([A-Za-z0-9_-]+)/);
    if (!match) continue;

    const playlistId = normalizePlaylistId(match[1]);
    if (seen.has(playlistId)) continue;
    seen.add(playlistId);

    const title =
      el.querySelector("#video-title")?.textContent?.trim() ??
      link?.getAttribute("title")?.trim() ??
      "Untitled";
    const countText =
      el.querySelector("#video-count-text")?.textContent ??
      el.querySelector("span.inline-metadata-item")?.textContent ??
      undefined;
    const thumbnailUrl = el
      .querySelector("img")
      ?.getAttribute("src") ?? undefined;

    results.push({
      playlistId,
      title,
      videoCount: parseVideoCount(countText),
      thumbnailUrl,
    });
  }

  return results;
}

export function parsePlaylistsFromPage(): ParsedPlaylist[] {
  if (typeof document === "undefined") return [];

  const seen = new Set<string>();
  const results: ParsedPlaylist[] = [];

  for (const playlist of scrapePlaylistsFromDom()) {
    if (!seen.has(playlist.playlistId)) {
      seen.add(playlist.playlistId);
      results.push(playlist);
    }
  }

  for (const script of document.querySelectorAll("script")) {
    const text = script.textContent;
    if (!text?.includes("ytInitialData")) continue;

    const data = extractJsonAfter(text, "ytInitialData");
    if (!data) continue;

    for (const playlist of parsePlaylistBrowseResponse(data)) {
      if (!seen.has(playlist.playlistId)) {
        seen.add(playlist.playlistId);
        results.push(playlist);
      }
    }
  }

  return results;
}

function mergePlaylistEntry(
  existing: ParsedPlaylist | undefined,
  incoming: ParsedPlaylist
): ParsedPlaylist {
  if (!existing) return incoming;
  return {
    playlistId: incoming.playlistId,
    title: incoming.title || existing.title,
    videoCount: incoming.videoCount ?? existing.videoCount,
    thumbnailUrl: incoming.thumbnailUrl ?? existing.thumbnailUrl,
  };
}

function mergePlaylists(
  primary: ParsedPlaylist[],
  secondary: ParsedPlaylist[]
): ParsedPlaylist[] {
  const byId = new Map<string, ParsedPlaylist>();
  for (const playlist of [...primary, ...secondary]) {
    byId.set(
      playlist.playlistId,
      mergePlaylistEntry(byId.get(playlist.playlistId), playlist)
    );
  }
  return [...byId.values()];
}

export async function fetchUserPlaylistsFromApi(): Promise<ParsedPlaylist[]> {
  const pageConfig = readYtCfgFromDom();

  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
    throw new Error("innertube browse failed: extension unavailable");
  }

  const response = (await chrome.runtime.sendMessage({
    type: "FETCH_USER_PLAYLISTS",
    config: pageConfig,
  })) as { playlists?: ParsedPlaylist[]; error?: string } | undefined;

  if (response?.playlists) return response.playlists;
  if (response?.error === "not signed in") {
    throw new Error("innertube browse failed: not signed in");
  }
  throw new Error(response?.error ?? "innertube browse failed");
}

export async function fetchUserPlaylists(): Promise<ParsedPlaylist[]> {
  let pagePlaylists = parsePlaylistsFromPage();
  if (pagePlaylists.length === 0) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    pagePlaylists = parsePlaylistsFromPage();
  }

  let apiPlaylists: ParsedPlaylist[] = [];
  let apiError: Error | null = null;

  try {
    apiPlaylists = await fetchUserPlaylistsFromApi();
  } catch (err) {
    apiError = err instanceof Error ? err : new Error(String(err));
  }

  const merged = mergePlaylists(apiPlaylists, pagePlaylists);
  if (merged.length > 0) return merged;
  if (apiError) throw apiError;
  return [];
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
