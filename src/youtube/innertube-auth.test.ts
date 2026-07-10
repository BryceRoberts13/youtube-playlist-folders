import { describe, it, expect } from "vitest";
import {
  buildAuthorizationHeader,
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
});

describe("buildAuthorizationHeader", () => {
  it("returns SAPISIDHASH when a SAPISID value is available", async () => {
    const header = await buildAuthorizationHeader("test-sapisid");
    expect(header).toMatch(/^SAPISIDHASH \d+_[a-f0-9]{40}$/);
  });

  it("returns null when no SAPISID cookie is present", async () => {
    const header = await buildAuthorizationHeader(undefined);
    expect(header).toBeNull();
  });
});
