import { describe, it, expect } from "vitest";
import {
  buildCreatePlaylistBody,
  parseCreatePlaylistResponse,
  type PlaylistPrivacy,
} from "./create-playlist";

describe("buildCreatePlaylistBody", () => {
  it("includes title, empty videoIds, and uppercase privacy", () => {
    const body = buildCreatePlaylistBody({
      title: "My list",
      privacy: "private",
      collaborate: false,
    });
    expect(body.title).toBe("My list");
    expect(body.videoIds).toEqual([]);
    expect(body.privacyStatus).toBe("PRIVATE");
  });

  it("maps unlisted and public privacy", () => {
    expect(
      buildCreatePlaylistBody({
        title: "A",
        privacy: "unlisted" as PlaylistPrivacy,
        collaborate: false,
      }).privacyStatus
    ).toBe("UNLISTED");
    expect(
      buildCreatePlaylistBody({
        title: "B",
        privacy: "public",
        collaborate: false,
      }).privacyStatus
    ).toBe("PUBLIC");
  });

  it("does not send collaborate fields (v1 no-op)", () => {
    const body = buildCreatePlaylistBody({
      title: "C",
      privacy: "private",
      collaborate: true,
    });
    expect(body).not.toHaveProperty("collaborate");
    expect(body).not.toHaveProperty("collaborative");
  });
});

describe("parseCreatePlaylistResponse", () => {
  it("reads playlistId from response", () => {
    expect(parseCreatePlaylistResponse({ playlistId: "PLabc123" })).toBe("PLabc123");
  });

  it("strips VL prefix", () => {
    expect(parseCreatePlaylistResponse({ playlistId: "VLPLabc123" })).toBe("PLabc123");
  });

  it("returns null when missing", () => {
    expect(parseCreatePlaylistResponse({})).toBeNull();
    expect(parseCreatePlaylistResponse(null)).toBeNull();
  });
});
