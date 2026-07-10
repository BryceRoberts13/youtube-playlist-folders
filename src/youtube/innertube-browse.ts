import type { InnertubePageConfig } from "./innertube-auth";
import {
  INNERTUBE_CONTEXT,
  parsePlaylistBrowseResponse,
  type ParsedPlaylist,
} from "./innertube-client";

const YOUTUBE_ORIGIN = "https://www.youtube.com";
const WEB_CLIENT_NAME_ID = "1";
const DEFAULT_INNERTUBE_API_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

export async function browseUserPlaylists(
  pageConfig: InnertubePageConfig,
  authHeader: string
): Promise<ParsedPlaylist[]> {
  const apiKey = pageConfig.INNERTUBE_API_KEY ?? DEFAULT_INNERTUBE_API_KEY;
  const clientVersion =
    pageConfig.INNERTUBE_CLIENT_VERSION ?? INNERTUBE_CONTEXT.client.clientVersion;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: authHeader,
    "X-Goog-AuthUser": "0",
    "X-Origin": YOUTUBE_ORIGIN,
    "X-Youtube-Client-Name": WEB_CLIENT_NAME_ID,
    "X-Youtube-Client-Version": clientVersion,
  };
  if (pageConfig.VISITOR_DATA) {
    headers["X-Goog-Visitor-Id"] = pageConfig.VISITOR_DATA;
  }

  const res = await fetch(
    `${YOUTUBE_ORIGIN}/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        context: {
          ...INNERTUBE_CONTEXT,
          client: {
            ...INNERTUBE_CONTEXT.client,
            clientVersion,
          },
        },
        browseId: "FEplaylist_aggregation",
      }),
      credentials: "include",
    }
  );

  if (!res.ok) {
    throw new Error(`innertube browse failed: ${res.status}`);
  }

  const data = await res.json();
  return parsePlaylistBrowseResponse(data);
}
