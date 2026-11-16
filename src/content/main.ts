import { openOverlay, closeOverlay } from "./overlay-host";
import type { OverlayMessage } from "../shared/messaging";
import { mountLibraryTree } from "./library-tree";
import { mountSaveDialogEnhancer } from "./save-dialog";
import { mountCreateDialogEnhancer } from "./create-dialog";
import { refreshPlaylists } from "../youtube/refresh-playlists";

chrome.runtime.onMessage.addListener((msg: OverlayMessage) => {
  if (msg.type === "OPEN_OVERLAY") openOverlay(msg.mode);
  if (msg.type === "CLOSE_OVERLAY") closeOverlay();
  if (msg.type === "REFRESH_PLAYLISTS") {
    void refreshPlaylists().catch((err) => {
      console.warn("[ypf] playlist refresh failed", err);
    });
  }
});

function init(): void {
  mountSaveDialogEnhancer();
  mountCreateDialogEnhancer();
  if (location.pathname === "/feed/playlists") {
    mountLibraryTree();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

document.addEventListener("yt-navigate-finish", () => {
  if (location.pathname === "/feed/playlists") {
    mountLibraryTree();
    void refreshPlaylists().catch((err) => {
      console.warn("[ypf] playlist refresh failed after navigation", err);
    });
  }
});
