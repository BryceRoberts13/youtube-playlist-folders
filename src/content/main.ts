import { openOverlay, closeOverlay } from "./overlay-host";
import type { OverlayMessage } from "../shared/messaging";
import { mountLibraryTree } from "./library-tree";
import { mountSaveDialogEnhancer } from "./save-dialog";
import { mountCreateDialogEnhancer } from "./create-dialog";
import { importLibraryOnce } from "../youtube/refresh-playlists";

chrome.runtime.onMessage.addListener((msg: OverlayMessage) => {
  if (msg.type === "OPEN_OVERLAY") openOverlay(msg.mode);
  if (msg.type === "CLOSE_OVERLAY") closeOverlay();
});

function init(): void {
  mountSaveDialogEnhancer();
  mountCreateDialogEnhancer();
  if (location.pathname === "/feed/playlists") {
    mountLibraryTree();
  }
  void importLibraryOnce().catch((err) => {
    console.warn("[ypf] playlist import failed", err);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

document.addEventListener("yt-navigate-finish", () => {
  if (location.pathname === "/feed/playlists") {
    mountLibraryTree();
  }
});
