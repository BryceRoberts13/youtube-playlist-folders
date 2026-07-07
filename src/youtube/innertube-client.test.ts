import { describe, it, expect } from "vitest";
import { parsePlaylistBrowseResponse } from "./innertube-client";

describe("parsePlaylistBrowseResponse", () => {
  it("extracts playlist id and title from shelf renderer", () => {
    const fixture = {
      contents: {
        sectionListRenderer: {
          contents: [
            {
              itemSectionRenderer: {
                contents: [
                  {
                    gridPlaylistRenderer: {
                      playlistId: "PLtest123",
                      title: { simpleText: "My Playlist" },
                      videoCountText: { simpleText: "12 videos" },
                      thumbnail: {
                        thumbnails: [{ url: "https://i.ytimg.com/thumb.jpg", width: 120, height: 90 }],
                      },
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    };
    const result = parsePlaylistBrowseResponse(fixture);
    expect(result).toEqual([
      {
        playlistId: "PLtest123",
        title: "My Playlist",
        videoCount: 12,
        thumbnailUrl: "https://i.ytimg.com/thumb.jpg",
      },
    ]);
  });
});
