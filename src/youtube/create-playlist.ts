import {
  buildInnertubeRequestHeaders,
  readYtCfgFromDom,
  type InnertubePageConfig,
} from "./innertube-auth";
import { INNERTUBE_CONTEXT } from "./innertube-client";

const YOUTUBE_ORIGIN = "https://www.youtube.com";
const DEFAULT_INNERTUBE_API_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

export type PlaylistPrivacy = "private" | "unlisted" | "public";

export interface CreatePlaylistInput {
  title: string;
  privacy: PlaylistPrivacy;
  /** UI parity only in v1 — not sent to Innertube. */
  collaborate: boolean;
}

export interface CreatePlaylistBody {
  title: string;
  videoIds: string[];
  privacyStatus: "PRIVATE" | "UNLISTED" | "PUBLIC";
}

const PRIVACY_MAP: Record<PlaylistPrivacy, CreatePlaylistBody["privacyStatus"]> = {
  private: "PRIVATE",
  unlisted: "UNLISTED",
  public: "PUBLIC",
};

export function buildCreatePlaylistBody(input: CreatePlaylistInput): CreatePlaylistBody {
  return {
    title: input.title,
    videoIds: [],
    privacyStatus: PRIVACY_MAP[input.privacy],
  };
}

export function parseCreatePlaylistResponse(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const playlistId = (data as { playlistId?: unknown }).playlistId;
  if (typeof playlistId !== "string" || !playlistId) return null;
  return playlistId.startsWith("VL") ? playlistId.slice(2) : playlistId;
}

export async function createPlaylistViaInnertube(
  pageConfig: InnertubePageConfig,
  authHeader: string,
  input: CreatePlaylistInput,
  cookieHeader?: string
): Promise<string> {
  const apiKey = pageConfig.INNERTUBE_API_KEY ?? DEFAULT_INNERTUBE_API_KEY;
  const clientVersion =
    pageConfig.INNERTUBE_CLIENT_VERSION ?? INNERTUBE_CONTEXT.client.clientVersion;

  const headers = buildInnertubeRequestHeaders(
    pageConfig,
    authHeader,
    clientVersion,
    { cookie: cookieHeader }
  );

  const client: Record<string, string> = {
    ...INNERTUBE_CONTEXT.client,
    clientVersion,
  };
  if (pageConfig.VISITOR_DATA) {
    client.visitorData = pageConfig.VISITOR_DATA;
  }

  const body = buildCreatePlaylistBody(input);

  const res = await fetch(
    `${YOUTUBE_ORIGIN}/youtubei/v1/playlist/create?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        context: {
          ...INNERTUBE_CONTEXT,
          client,
        },
        ...body,
      }),
      credentials: cookieHeader ? "omit" : "include",
    }
  );

  if (!res.ok) {
    throw new Error(`innertube playlist create failed: ${res.status}`);
  }

  const data = await res.json();
  const playlistId = parseCreatePlaylistResponse(data);
  if (!playlistId) {
    throw new Error("innertube playlist create failed: missing playlistId");
  }
  return playlistId;
}

export async function createUserPlaylist(input: CreatePlaylistInput): Promise<string> {
  const pageConfig = readYtCfgFromDom();

  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
    throw new Error("playlist create failed: extension unavailable");
  }

  const response = (await chrome.runtime.sendMessage({
    type: "CREATE_PLAYLIST",
    config: pageConfig,
    title: input.title,
    privacy: input.privacy,
    collaborate: input.collaborate,
  })) as { playlistId?: string; error?: string } | undefined;

  if (response?.playlistId) return response.playlistId;
  if (response?.error === "not signed in") {
    throw new Error("playlist create failed: not signed in");
  }
  throw new Error(response?.error ?? "playlist create failed");
}
