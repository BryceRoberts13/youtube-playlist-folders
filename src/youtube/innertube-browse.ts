import {
  buildInnertubeRequestHeaders,
  type InnertubePageConfig,
} from "./innertube-auth";
import {
  INNERTUBE_CONTEXT,
  parsePlaylistBrowseResponse,
  type ParsedPlaylist,
} from "./innertube-client";

const YOUTUBE_ORIGIN = "https://www.youtube.com";
const DEFAULT_INNERTUBE_API_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

export async function browseUserPlaylists(
  pageConfig: InnertubePageConfig,
  authHeader: string,
  cookieHeader?: string
): Promise<ParsedPlaylist[]> {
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

  const res = await fetch(
    `${YOUTUBE_ORIGIN}/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        context: {
          ...INNERTUBE_CONTEXT,
          client,
        },
        browseId: "FEplaylist_aggregation",
      }),
      // When Cookie is set explicitly, omit auto credentials to avoid jar clashes.
      credentials: cookieHeader ? "omit" : "include",
    }
  );

  if (!res.ok) {
    throw new Error(`innertube browse failed: ${res.status}`);
  }

  const data = await res.json();
  return parsePlaylistBrowseResponse(data);
}
