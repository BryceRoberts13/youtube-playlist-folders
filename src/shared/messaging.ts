export type OverlayMode = "browse" | "search";

export type ContentMessage =
  | { type: "OPEN_OVERLAY"; mode: OverlayMode }
  | { type: "CLOSE_OVERLAY" }
  | { type: "REFRESH_PLAYLISTS" };

export type OverlayMessage = ContentMessage;
