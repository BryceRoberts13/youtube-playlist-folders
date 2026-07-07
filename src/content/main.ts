import { openOverlay, closeOverlay } from "./overlay-host";
import type { OverlayMessage } from "../shared/messaging";
import { mountLibraryTree } from "./library-tree";

chrome.runtime.onMessage.addListener((msg: OverlayMessage) => {
  if (msg.type === "OPEN_OVERLAY") openOverlay(msg.mode);
  if (msg.type === "CLOSE_OVERLAY") closeOverlay();
});

function init(): void {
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
  if (location.pathname === "/feed/playlists") mountLibraryTree();
});
