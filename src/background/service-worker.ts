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

void chrome.alarms.clear("playlist-refresh");

async function readCookiesForYoutube(): Promise<chrome.cookies.Cookie[]> {
  const unpartitioned = await chrome.cookies.getAll({ domain: "youtube.com" });

  let partitioned: chrome.cookies.Cookie[] = [];
  try {
    partitioned = await chrome.cookies.getAll({
      domain: "youtube.com",
      partitionKey: { topLevelSite: "https://www.youtube.com" },
    } as chrome.cookies.GetAllDetails);
  } catch {
    // partitionKey unsupported in older Chromium builds
  }

  return [...unpartitioned, ...partitioned];
}

async function getAuthCookieValues(): Promise<AuthCookieValues> {
  const cookies = await readCookiesForYoutube();
  const byName = new Map<string, string>();
  for (const cookie of cookies) {
    if (cookie.value) byName.set(cookie.name, cookie.value);
  }

  return {
    sapisid: byName.get("SAPISID"),
    sapisid1p: byName.get("__Secure-1PAPISID"),
    sapisid3p: byName.get("__Secure-3PAPISID"),
  };
}

/** Build Cookie header so SW fetches include CHIPS session cookies Chrome omits automatically. */
async function getYoutubeCookieHeader(): Promise<string | undefined> {
  const cookies = await readCookiesForYoutube();
  const byName = new Map<string, string>();
  for (const cookie of cookies) {
    if (cookie.value) byName.set(cookie.name, cookie.value);
  }
  if (byName.size === 0) return undefined;
  return [...byName.entries()]
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.alarms.clear("playlist-refresh");

  const stored = await chrome.storage.local.get("extensionState");
  const state = stored.extensionState as { revision?: number } | undefined;
  if (!state || state.revision === 0) {
    console.log("YouTube Playlist Folders installed");
  }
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
        const cookieHeader = await getYoutubeCookieHeader();
        const playlists = await browseUserPlaylists(
          msg.config,
          authHeader,
          cookieHeader
        );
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
        const cookieHeader = await getYoutubeCookieHeader();
        const playlistId = await createPlaylistViaInnertube(
          msg.config,
          authHeader,
          {
            title: msg.title,
            privacy: msg.privacy,
            collaborate: msg.collaborate,
          },
          cookieHeader
        );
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
