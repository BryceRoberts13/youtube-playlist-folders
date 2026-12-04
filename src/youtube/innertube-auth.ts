const YOUTUBE_ORIGIN = "https://www.youtube.com";

const YTCFG_KEYS = [
  "INNERTUBE_API_KEY",
  "INNERTUBE_CLIENT_VERSION",
  "VISITOR_DATA",
  "SESSION_INDEX",
  "DELEGATED_SESSION_ID",
] as const;

export type YtCfgKey = (typeof YTCFG_KEYS)[number];
export type InnertubePageConfig = Record<YtCfgKey, string | undefined>;

export type AuthCookieValues = {
  sapisid?: string;
  sapisid1p?: string;
  sapisid3p?: string;
};

export type BuildAuthorizationOptions = {
  now?: () => number;
};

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

function readDocumentAuthCookies(): AuthCookieValues {
  return {
    sapisid: getCookie("SAPISID"),
    sapisid1p: getCookie("__Secure-1PAPISID"),
    sapisid3p: getCookie("__Secure-3PAPISID"),
  };
}

async function readExtensionAuthCookies(): Promise<AuthCookieValues> {
  if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
    return {};
  }
  try {
    const response = (await chrome.runtime.sendMessage({
      type: "GET_AUTH_COOKIES",
    })) as AuthCookieValues | undefined;
    return {
      sapisid: decodeCookieValue(response?.sapisid),
      sapisid1p: decodeCookieValue(response?.sapisid1p),
      sapisid3p: decodeCookieValue(response?.sapisid3p),
    };
  } catch {
    return {};
  }
}

function decodeCookieValue(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function hasAnyAuthCookie(cookies: AuthCookieValues): boolean {
  return Boolean(cookies.sapisid || cookies.sapisid1p || cookies.sapisid3p);
}

export async function getAuthCookieValues(): Promise<AuthCookieValues> {
  const fromDocument = readDocumentAuthCookies();
  if (hasAnyAuthCookie(fromDocument)) return fromDocument;
  return readExtensionAuthCookies();
}

/** @deprecated Prefer getAuthCookieValues / buildAuthorizationHeader with cookies. */
export async function getSapisidValue(): Promise<string | undefined> {
  const cookies = await getAuthCookieValues();
  return cookies.sapisid ?? cookies.sapisid3p ?? cookies.sapisid1p;
}

export async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-1", data);
  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function buildHashToken(
  headerName: string,
  secret: string,
  timestamp: number
): Promise<string> {
  const digest = await sha1Hex(`${timestamp} ${secret} ${YOUTUBE_ORIGIN}`);
  return `${headerName} ${timestamp}_${digest}`;
}

export async function buildAuthorizationHeader(
  cookies?: AuthCookieValues,
  options: BuildAuthorizationOptions = {}
): Promise<string | null> {
  const resolved = cookies ?? (await getAuthCookieValues());

  const baseSecret = resolved.sapisid ?? resolved.sapisid3p;
  if (!baseSecret && !resolved.sapisid1p && !resolved.sapisid3p) {
    return null;
  }

  const timestamp = Math.floor((options.now?.() ?? Date.now()) / 1000);
  const tokens: string[] = [];

  if (baseSecret) {
    tokens.push(await buildHashToken("SAPISIDHASH", baseSecret, timestamp));
  }
  if (resolved.sapisid1p) {
    tokens.push(
      await buildHashToken("SAPISID1PHASH", resolved.sapisid1p, timestamp)
    );
  }
  if (resolved.sapisid3p) {
    tokens.push(
      await buildHashToken("SAPISID3PHASH", resolved.sapisid3p, timestamp)
    );
  }

  return tokens.length > 0 ? tokens.join(" ") : null;
}

export function extractYtCfgValue(
  source: string,
  key: YtCfgKey
): string | undefined {
  const setMatch = source.match(
    new RegExp(`ytcfg\\.set\\(\\s*["']${key}["']\\s*,\\s*["']([^"']+)["']`)
  );
  if (setMatch?.[1]) return setMatch[1];

  const setNumericMatch = source.match(
    new RegExp(`ytcfg\\.set\\(\\s*["']${key}["']\\s*,\\s*(-?\\d+)`)
  );
  if (setNumericMatch?.[1]) return setNumericMatch[1];

  const jsonMatch = source.match(
    new RegExp(`["']${key}["']\\s*:\\s*["']([^"']+)["']`)
  );
  if (jsonMatch?.[1]) return jsonMatch[1];

  const jsonNumericMatch = source.match(
    new RegExp(`["']${key}["']\\s*:\\s*(-?\\d+)`)
  );
  if (jsonNumericMatch?.[1]) return jsonNumericMatch[1];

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

function emptyPageConfig(): InnertubePageConfig {
  return {
    INNERTUBE_API_KEY: undefined,
    INNERTUBE_CLIENT_VERSION: undefined,
    VISITOR_DATA: undefined,
    SESSION_INDEX: undefined,
    DELEGATED_SESSION_ID: undefined,
  };
}

function readYtCfgBlob(source: string): InnertubePageConfig | null {
  const markerIdx = source.indexOf("ytcfg.set");
  if (markerIdx === -1) return null;

  const braceStart = source.indexOf("{", markerIdx);
  const parsed = extractJsonObjectAt(source, braceStart);
  if (!parsed) return null;

  const values = emptyPageConfig();

  for (const key of YTCFG_KEYS) {
    const value = parsed[key];
    if (typeof value === "string" && value) values[key] = value;
    else if (typeof value === "number") values[key] = String(value);
  }

  return YTCFG_KEYS.some((key) => values[key]) ? values : null;
}

export function readYtCfgFromDom(): InnertubePageConfig {
  const values = emptyPageConfig();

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

export type InnertubeRequestHeaderOptions = {
  /** Explicit Cookie header — needed from the service worker when CHIPS cookies are not auto-attached. */
  cookie?: string;
};

export function buildInnertubeRequestHeaders(
  pageConfig: InnertubePageConfig,
  authHeader: string,
  clientVersion: string,
  options: InnertubeRequestHeaderOptions = {}
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: authHeader,
    "X-Goog-AuthUser": pageConfig.SESSION_INDEX ?? "0",
    Origin: YOUTUBE_ORIGIN,
    Referer: `${YOUTUBE_ORIGIN}/`,
    "X-Origin": YOUTUBE_ORIGIN,
    "X-Youtube-Client-Name": "1",
    "X-Youtube-Client-Version": clientVersion,
  };
  if (pageConfig.VISITOR_DATA) {
    headers["X-Goog-Visitor-Id"] = pageConfig.VISITOR_DATA;
  }
  if (pageConfig.DELEGATED_SESSION_ID) {
    headers["X-Goog-PageId"] = pageConfig.DELEGATED_SESSION_ID;
  }
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }
  return headers;
}
