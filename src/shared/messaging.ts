export type OverlayMode = "browse" | "search";

export type ContentMessage =
  | { type: "OPEN_OVERLAY"; mode: OverlayMode }
  | { type: "CLOSE_OVERLAY" };

export type OverlayMessage = ContentMessage;
