import { loadState } from "../store/sync-manager";
import type { ContentMessage } from "../shared/messaging";

const REFRESH_ALARM = "playlist-refresh";
const REFRESH_INTERVAL_MINUTES = 30;

async function notifyYoutubeTabsRefresh(): Promise<void> {
  const tabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" });
  const message: ContentMessage = { type: "REFRESH_PLAYLISTS" };
  await Promise.all(
    tabs.map(async (tab) => {
      if (!tab.id) return;
      try {
        await chrome.tabs.sendMessage(tab.id, message);
      } catch {
        // Tab may not have content script loaded yet.
      }
    })
  );
}

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.alarms.create(REFRESH_ALARM, {
    periodInMinutes: REFRESH_INTERVAL_MINUTES,
  });

  const state = await loadState();
  if (state.revision === 0) {
    console.log("YouTube Playlist Folders installed");
  }

  await notifyYoutubeTabsRefresh();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== REFRESH_ALARM) return;
  await notifyYoutubeTabsRefresh();
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.includes("youtube.com")) return;
  const mode = command === "playlist-search" ? "search" : "browse";
  await chrome.tabs.sendMessage(tab.id, { type: "OPEN_OVERLAY", mode });
});
