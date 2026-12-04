import { describe, it, expect } from "vitest";
import {
  buildAuthorizationHeader,
  buildInnertubeRequestHeaders,
  extractYtCfgValue,
  sha1Hex,
} from "./innertube-auth";

describe("sha1Hex", () => {
  it("hashes input with SHA-1", async () => {
    const hash = await sha1Hex("hello");
    expect(hash).toBe("aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d");
  });
});

describe("extractYtCfgValue", () => {
  it("reads values from ytcfg.set calls", () => {
    const source =
      "ytcfg.set('INNERTUBE_API_KEY', 'AIzaTest'); ytcfg.set(\"VISITOR_DATA\", \"Cg...\");";
    expect(extractYtCfgValue(source, "INNERTUBE_API_KEY")).toBe("AIzaTest");
    expect(extractYtCfgValue(source, "VISITOR_DATA")).toBe("Cg...");
  });

  it("reads values from embedded JSON", () => {
    const source = '{"INNERTUBE_CLIENT_VERSION":"2.20260220.01.00"}';
    expect(extractYtCfgValue(source, "INNERTUBE_CLIENT_VERSION")).toBe(
      "2.20260220.01.00"
    );
  });

  it("reads values from ytcfg.set JSON blob", () => {
    const source =
      'ytcfg.set({"INNERTUBE_API_KEY":"AIzaTest","INNERTUBE_CLIENT_VERSION":"2.20260706.00.00","VISITOR_DATA":"Cg123"});';
    expect(extractYtCfgValue(source, "INNERTUBE_API_KEY")).toBe("AIzaTest");
    expect(extractYtCfgValue(source, "INNERTUBE_CLIENT_VERSION")).toBe(
      "2.20260706.00.00"
    );
    expect(extractYtCfgValue(source, "VISITOR_DATA")).toBe("Cg123");
  });

  it("reads SESSION_INDEX and DELEGATED_SESSION_ID", () => {
    const source =
      'ytcfg.set({"SESSION_INDEX":"1","DELEGATED_SESSION_ID":"delegated-abc"});';
    expect(extractYtCfgValue(source, "SESSION_INDEX")).toBe("1");
    expect(extractYtCfgValue(source, "DELEGATED_SESSION_ID")).toBe(
      "delegated-abc"
    );
  });

  it("reads numeric SESSION_INDEX values", () => {
    expect(extractYtCfgValue('{"SESSION_INDEX":2}', "SESSION_INDEX")).toBe("2");
    expect(
      extractYtCfgValue("ytcfg.set('SESSION_INDEX', 0);", "SESSION_INDEX")
    ).toBe("0");
  });
});

describe("buildAuthorizationHeader", () => {
  it("returns SAPISIDHASH when a SAPISID value is available", async () => {
    const header = await buildAuthorizationHeader({ sapisid: "test-sapisid" });
    expect(header).toMatch(/^SAPISIDHASH \d+_[a-f0-9]{40}$/);
  });

  it("includes 1P and 3P hashes when those cookies are present", async () => {
    const header = await buildAuthorizationHeader({
      sapisid: "base-sapisid",
      sapisid1p: "one-p-sapisid",
      sapisid3p: "three-p-sapisid",
    });
    expect(header).toMatch(
      /^SAPISIDHASH \d+_[a-f0-9]{40} SAPISID1PHASH \d+_[a-f0-9]{40} SAPISID3PHASH \d+_[a-f0-9]{40}$/
    );
  });

  it("falls back to 3P cookie for SAPISIDHASH when SAPISID is missing", async () => {
    const header = await buildAuthorizationHeader({
      sapisid3p: "three-p-only",
    });
    expect(header).toMatch(
      /^SAPISIDHASH \d+_[a-f0-9]{40} SAPISID3PHASH \d+_[a-f0-9]{40}$/
    );
  });

  it("returns null when no SAPISID cookie is present", async () => {
    const header = await buildAuthorizationHeader({});
    expect(header).toBeNull();
  });

  it("hashes each cookie with the shared timestamp and youtube origin", async () => {
    const now = 1_700_000_000;
    const header = await buildAuthorizationHeader(
      {
        sapisid: "base",
        sapisid1p: "one",
        sapisid3p: "three",
      },
      { now: () => now * 1000 }
    );
    const origin = "https://www.youtube.com";
    const base = await sha1Hex(`${now} base ${origin}`);
    const one = await sha1Hex(`${now} one ${origin}`);
    const three = await sha1Hex(`${now} three ${origin}`);
    expect(header).toBe(
      `SAPISIDHASH ${now}_${base} SAPISID1PHASH ${now}_${one} SAPISID3PHASH ${now}_${three}`
    );
  });
});

describe("buildInnertubeRequestHeaders", () => {
  it("uses SESSION_INDEX and DELEGATED_SESSION_ID when present", () => {
    const headers = buildInnertubeRequestHeaders(
      {
        INNERTUBE_API_KEY: undefined,
        INNERTUBE_CLIENT_VERSION: undefined,
        VISITOR_DATA: "visitor",
        SESSION_INDEX: "2",
        DELEGATED_SESSION_ID: "page-id",
      },
      "SAPISIDHASH 1_abc",
      "2.20260723.00.00"
    );
    expect(headers["X-Goog-AuthUser"]).toBe("2");
    expect(headers["X-Goog-PageId"]).toBe("page-id");
    expect(headers["X-Goog-Visitor-Id"]).toBe("visitor");
    expect(headers["X-Youtube-Client-Version"]).toBe("2.20260723.00.00");
    expect(headers.Origin).toBe("https://www.youtube.com");
    expect(headers.Referer).toBe("https://www.youtube.com/");
  });

  it("defaults AuthUser to 0 when SESSION_INDEX is missing", () => {
    const headers = buildInnertubeRequestHeaders(
      {
        INNERTUBE_API_KEY: undefined,
        INNERTUBE_CLIENT_VERSION: undefined,
        VISITOR_DATA: undefined,
        SESSION_INDEX: undefined,
        DELEGATED_SESSION_ID: undefined,
      },
      "SAPISIDHASH 1_abc",
      "2.0"
    );
    expect(headers["X-Goog-AuthUser"]).toBe("0");
    expect(headers["X-Goog-PageId"]).toBeUndefined();
  });

  it("includes Cookie when provided", () => {
    const headers = buildInnertubeRequestHeaders(
      {
        INNERTUBE_API_KEY: undefined,
        INNERTUBE_CLIENT_VERSION: undefined,
        VISITOR_DATA: undefined,
        SESSION_INDEX: undefined,
        DELEGATED_SESSION_ID: undefined,
      },
      "SAPISIDHASH 1_abc",
      "2.0",
      { cookie: "SAPISID=abc; SID=xyz" }
    );
    expect(headers.Cookie).toBe("SAPISID=abc; SID=xyz");
  });
});
