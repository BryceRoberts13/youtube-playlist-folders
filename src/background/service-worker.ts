import { loadState } from "../store/sync-manager";

chrome.runtime.onInstalled.addListener(async () => {
  const state = await loadState();
  if (state.revision === 0) {
    console.log("YouTube Playlist Folders installed");
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes("youtube.com")) return;
  const mode = command === "playlist-search" ? "search" : "browse";
  await chrome.tabs.sendMessage(tab.id, { type: "OPEN_OVERLAY", mode });
});
