const YOUTUBE_ORIGIN = "https://www.youtube.com";

const YTCFG_KEYS = [
  "INNERTUBE_API_KEY",
  "INNERTUBE_CLIENT_VERSION",
  "VISITOR_DATA",
] as const;

const AUTH_COOKIE_NAMES = ["SAPISID", "__Secure-3PAPISID", "__Secure-1PAPISID"] as const;

export type YtCfgKey = (typeof YTCFG_KEYS)[number];
export type InnertubePageConfig = Record<YtCfgKey, string | undefined>;

export function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  if (!match) return undefined;
  const value = match.slice(name.length + 1);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function readDocumentSapisid(): string | undefined {
  for (const name of AUTH_COOKIE_NAMES) {
    const value = getCookie(name);
    if (value) return value;
  }
  return undefined;
}

async function readExtensionSapisid(): Promise<string | undefined> {
  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return undefined;
  try {
    const response = (await chrome.runtime.sendMessage({
      type: "GET_AUTH_COOKIES",
    })) as { sapisid?: string } | undefined;
    if (!response?.sapisid) return undefined;
    try {
      return decodeURIComponent(response.sapisid);
    } catch {
      return response.sapisid;
    }
  } catch {
    return undefined;
  }
}

export async function getSapisidValue(): Promise<string | undefined> {
  return readDocumentSapisid() ?? (await readExtensionSapisid());
}

export async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-1", data);
  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function buildAuthorizationHeader(
  sapisid?: string
): Promise<string | null> {
  const resolved = sapisid ?? (await getSapisidValue());
  if (!resolved) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const hash = await sha1Hex(`${timestamp} ${resolved} ${YOUTUBE_ORIGIN}`);
  return `SAPISIDHASH ${timestamp}_${hash}`;
}

export function extractYtCfgValue(
  source: string,
  key: YtCfgKey
): string | undefined {
  const setMatch = source.match(
    new RegExp(`ytcfg\\.set\\(\\s*["']${key}["']\\s*,\\s*["']([^"']+)["']`)
  );
  if (setMatch?.[1]) return setMatch[1];

  const jsonMatch = source.match(
    new RegExp(`["']${key}["']\\s*:\\s*["']([^"']+)["']`)
  );
  if (jsonMatch?.[1]) return jsonMatch[1];

  return undefined;
}

function extractJsonObjectAt(
  text: string,
  braceStart: number
): Record<string, unknown> | null {
  if (braceStart < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = braceStart; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(text.slice(braceStart, i + 1));
          return typeof parsed === "object" && parsed ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

function readYtCfgBlob(source: string): InnertubePageConfig | null {
  const markerIdx = source.indexOf("ytcfg.set");
  if (markerIdx === -1) return null;

  const braceStart = source.indexOf("{", markerIdx);
  const parsed = extractJsonObjectAt(source, braceStart);
  if (!parsed) return null;

  const values: InnertubePageConfig = {
    INNERTUBE_API_KEY: undefined,
    INNERTUBE_CLIENT_VERSION: undefined,
    VISITOR_DATA: undefined,
  };

  for (const key of YTCFG_KEYS) {
    const value = parsed[key];
    if (typeof value === "string" && value) values[key] = value;
  }

  return YTCFG_KEYS.some((key) => values[key]) ? values : null;
}

export function readYtCfgFromDom(): InnertubePageConfig {
  const values: InnertubePageConfig = {
    INNERTUBE_API_KEY: undefined,
    INNERTUBE_CLIENT_VERSION: undefined,
    VISITOR_DATA: undefined,
  };

  if (typeof document === "undefined") return values;

  for (const script of document.querySelectorAll("script")) {
    const text = script.textContent;
    if (!text?.includes("ytcfg.set") && !text?.includes("INNERTUBE")) continue;

    const blob = readYtCfgBlob(text);
    if (blob) {
      for (const key of YTCFG_KEYS) {
        if (!values[key] && blob[key]) values[key] = blob[key];
      }
    }

    for (const key of YTCFG_KEYS) {
      if (values[key]) continue;
      const value = extractYtCfgValue(text, key);
      if (value) values[key] = value;
    }

    if (YTCFG_KEYS.every((key) => values[key])) break;
  }

  return values;
}
