import { describe, it, expect } from "vitest";
import {
  parsePlaylistBrowseResponse,
  parsePlaylistsFromPage,
} from "./innertube-client";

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

  it("extracts playlists from lockupViewModel", () => {
    const fixture = {
      lockupViewModel: {
        contentId: "PLlockup123",
        contentType: "LOCKUP_CONTENT_TYPE_PLAYLIST",
        metadata: {
          lockupMetadataViewModel: {
            title: { content: "AI Playlist" },
            metadata: {
              contentMetadataViewModel: {
                metadataRows: [
                  {
                    metadataParts: [{ text: { content: "12 videos" } }],
                  },
                ],
              },
            },
          },
        },
        contentImage: {
          collectionThumbnailViewModel: {
            primaryThumbnail: {
              thumbnailViewModel: {
                image: {
                  sources: [{ url: "https://i.ytimg.com/lockup.jpg" }],
                },
              },
            },
          },
        },
      },
    };

    expect(parsePlaylistBrowseResponse(fixture)).toEqual([
      {
        playlistId: "PLlockup123",
        title: "AI Playlist",
        videoCount: 12,
        thumbnailUrl: "https://i.ytimg.com/lockup.jpg",
      },
    ]);
  });

  it("extracts video count from lockup thumbnail badges", () => {
    const fixture = {
      lockupViewModel: {
        contentId: "PLbadge123",
        contentType: "LOCKUP_CONTENT_TYPE_PLAYLIST",
        metadata: {
          lockupMetadataViewModel: {
            title: { content: "Badge Playlist" },
            metadata: {
              contentMetadataViewModel: {
                metadataRows: [
                  {
                    metadataParts: [{ text: { content: "View full playlist" } }],
                  },
                ],
              },
            },
          },
        },
        contentImage: {
          collectionThumbnailViewModel: {
            primaryThumbnail: {
              thumbnailViewModel: {
                image: {
                  sources: [{ url: "https://i.ytimg.com/badge.jpg" }],
                },
                overlays: [
                  {
                    thumbnailOverlayBadgeViewModel: {
                      thumbnailBadges: [
                        {
                          thumbnailBadgeViewModel: {
                            text: "12 videos",
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          },
        },
      },
    };

    expect(parsePlaylistBrowseResponse(fixture)).toEqual([
      {
        playlistId: "PLbadge123",
        title: "Badge Playlist",
        videoCount: 12,
        thumbnailUrl: "https://i.ytimg.com/badge.jpg",
      },
    ]);
  });

  it("extracts video count from lockup thumbnail overlays", () => {
    const fixture = {
      lockupViewModel: {
        contentId: "PLoverlay123",
        contentType: "LOCKUP_CONTENT_TYPE_PLAYLIST",
        metadata: {
          lockupMetadataViewModel: {
            title: { content: "Overlay Playlist" },
          },
        },
        thumbnailOverlays: [
          {
            thumbnailOverlaySidePanelRenderer: {
              text: { simpleText: "8 videos" },
            },
          },
        ],
        contentImage: {
          collectionThumbnailViewModel: {
            primaryThumbnail: {
              thumbnailViewModel: {
                image: {
                  sources: [{ url: "https://i.ytimg.com/overlay.jpg" }],
                },
              },
            },
          },
        },
      },
    };

    expect(parsePlaylistBrowseResponse(fixture)).toEqual([
      {
        playlistId: "PLoverlay123",
        title: "Overlay Playlist",
        videoCount: 8,
        thumbnailUrl: "https://i.ytimg.com/overlay.jpg",
      },
    ]);
  });
});

describe("parsePlaylistsFromPage", () => {
  it("returns empty when document is unavailable", () => {
    expect(parsePlaylistsFromPage()).toEqual([]);
  });
});
