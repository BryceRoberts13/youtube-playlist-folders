import type {
  AuthCookiesResponse,
  ContentMessage,
  CreatePlaylistResponse,
  FetchUserPlaylistsResponse,
} from "../shared/messaging";
import {
  buildAuthorizationHeader,
  type AuthCookieValues,
} from "../youtube/innertube-auth";
import { browseUserPlaylists } from "../youtube/innertube-browse";
import { createPlaylistViaInnertube } from "../youtube/create-playlist";

const REFRESH_ALARM = "playlist-refresh";
const REFRESH_INTERVAL_MINUTES = 30;
const YOUTUBE_URL = "https://www.youtube.com";

async function getAuthCookieValues(): Promise<AuthCookieValues> {
  const names = {
    sapisid: "SAPISID",
    sapisid1p: "__Secure-1PAPISID",
    sapisid3p: "__Secure-3PAPISID",
  } as const;

  const readOne = async (name: string): Promise<string | undefined> => {
    const direct = await chrome.cookies.get({ url: YOUTUBE_URL, name });
    if (direct?.value) return direct.value;

    // Partitioned cookies (CHIPS) need an explicit partition key.
    try {
      const partitioned = await chrome.cookies.get({
        url: YOUTUBE_URL,
        name,
        partitionKey: { topLevelSite: "https://www.youtube.com" },
      } as chrome.cookies.Details);
      if (partitioned?.value) return partitioned.value;
    } catch {
      // partitionKey unsupported in older Chromium builds
    }

    const matches = await chrome.cookies.getAll({
      domain: "youtube.com",
      name,
    });
    return matches.find((cookie) => cookie.value)?.value;
  };

  const [sapisid, sapisid1p, sapisid3p] = await Promise.all([
    readOne(names.sapisid),
    readOne(names.sapisid1p),
    readOne(names.sapisid3p),
  ]);

  return { sapisid, sapisid1p, sapisid3p };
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
    void getAuthCookieValues().then((cookies) => {
      const response: AuthCookiesResponse = cookies;
      sendResponse(response);
    });
    return true;
  }

  if (msg.type === "FETCH_USER_PLAYLISTS") {
    void (async () => {
      try {
        const cookies = await getAuthCookieValues();
        const authHeader = await buildAuthorizationHeader(cookies);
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

  if (msg.type === "CREATE_PLAYLIST") {
    void (async () => {
      try {
        const cookies = await getAuthCookieValues();
        const authHeader = await buildAuthorizationHeader(cookies);
        if (!authHeader) {
          sendResponse({ error: "not signed in" } satisfies CreatePlaylistResponse);
          return;
        }
        const playlistId = await createPlaylistViaInnertube(msg.config, authHeader, {
          title: msg.title,
          privacy: msg.privacy,
          collaborate: msg.collaborate,
        });
        sendResponse({ playlistId } satisfies CreatePlaylistResponse);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        sendResponse({ error: message } satisfies CreatePlaylistResponse);
      }
    })();
    return true;
  }

  return undefined;
});
