export type OverlayMode = "browse" | "search";

export type { InnertubePageConfig } from "../youtube/innertube-auth";

import type { InnertubePageConfig } from "../youtube/innertube-auth";

export type ContentMessage =
  | { type: "OPEN_OVERLAY"; mode: OverlayMode }
  | { type: "CLOSE_OVERLAY" }
  | { type: "REFRESH_PLAYLISTS" }
  | { type: "GET_AUTH_COOKIES" }
  | { type: "FETCH_USER_PLAYLISTS"; config: InnertubePageConfig }
  | {
      type: "CREATE_PLAYLIST";
      config: InnertubePageConfig;
      title: string;
      privacy: "private" | "unlisted" | "public";
      collaborate: boolean;
    };

export type AuthCookiesResponse = {
  sapisid?: string;
  sapisid1p?: string;
  sapisid3p?: string;
};

export type FetchUserPlaylistsResponse = {
  playlists?: Array<{
    playlistId: string;
    title: string;
    videoCount?: number;
    thumbnailUrl?: string;
  }>;
  error?: string;
};

export type CreatePlaylistResponse = {
  playlistId?: string;
  error?: string;
};

export type OverlayMessage = ContentMessage;
