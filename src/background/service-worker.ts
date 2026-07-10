import type {
  AuthCookiesResponse,
  ContentMessage,
  FetchUserPlaylistsResponse,
} from "../shared/messaging";
import { buildAuthorizationHeader } from "../youtube/innertube-auth";
import { browseUserPlaylists } from "../youtube/innertube-browse";

const REFRESH_ALARM = "playlist-refresh";
const REFRESH_INTERVAL_MINUTES = 30;
const YOUTUBE_URL = "https://www.youtube.com";

const AUTH_COOKIE_NAMES = ["SAPISID", "__Secure-3PAPISID", "__Secure-1PAPISID"] as const;

async function getAuthCookieValue(): Promise<string | undefined> {
  for (const name of AUTH_COOKIE_NAMES) {
    const cookie = await chrome.cookies.get({ url: YOUTUBE_URL, name });
    if (cookie?.value) return cookie.value;
  }
  return undefined;
}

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

  const stored = await chrome.storage.local.get("extensionState");
  const state = stored.extensionState as { revision?: number } | undefined;
  if (!state || state.revision === 0) {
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

chrome.runtime.onMessage.addListener((msg: ContentMessage, _sender, sendResponse) => {
  if (msg.type === "GET_AUTH_COOKIES") {
    void getAuthCookieValue().then((sapisid) => {
      const response: AuthCookiesResponse = sapisid ? { sapisid } : {};
      sendResponse(response);
    });
    return true;
  }

  if (msg.type === "FETCH_USER_PLAYLISTS") {
    void (async () => {
      try {
        const sapisid = await getAuthCookieValue();
        const authHeader = await buildAuthorizationHeader(sapisid);
        if (!authHeader) {
          const response: FetchUserPlaylistsResponse = { error: "not signed in" };
          sendResponse(response);
          return;
        }
        const playlists = await browseUserPlaylists(msg.config, authHeader);
        sendResponse({ playlists } satisfies FetchUserPlaylistsResponse);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        sendResponse({ error: message } satisfies FetchUserPlaylistsResponse);
      }
    })();
    return true;
  }

  return undefined;
});
