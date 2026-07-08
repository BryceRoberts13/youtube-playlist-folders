# YouTube Playlist Folders

Organize YouTube playlists into folders — a Chromium MV3 extension that adds a synced folder tree over your flat playlist list.

**Repo:** `~/Desktop/Summer 2026/Coding Projects/youtube-playlist-folders`

## Load unpacked

```bash
npm install
npm run build
```

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `dist/` folder.

Shortcuts are remappable under `chrome://extensions/shortcuts`.

## Keyboard shortcuts

| Shortcut | Mode |
| --- | --- |
| `Alt+Shift+P` | Browse — folder tree with CRUD |
| `Alt+Shift+L` | Search — fuzzy jump to a playlist |

Press `Esc` to close the overlay.

## Features (v1)

- **Folder tree on library page** — replaces the flat playlist grid at `/feed/playlists` with an expandable folder tree
- **Overlay browse** — open the folder tree from any `youtube.com` page via `Alt+Shift+P`
- **Fuzzy search** — type-to-filter playlist jump via `Alt+Shift+L` (title + folder breadcrumb)
- **Folder CRUD** — create, rename, and delete folders; deleted folders move playlists to Unfiled
- **Drag-and-drop** — move playlists between folders on the library page and in the overlay
- **Unfiled bucket** — playlists not yet placed in a folder appear under Unfiled
- **Playlist sync** — fetches your playlists via YouTube's innertube API; periodic refresh detects orphans
- **Chrome sync** — folder structure stored in `chrome.storage.sync` and syncs across Chromium profiles
- **Non-destructive** — uninstalling removes only extension metadata; YouTube playlists are untouched

## Manual QA checklist

| # | Check | Pass |
|---|-------|------|
| 1 | Extension loads in Chrome + Arc | |
| 2 | `/feed/playlists` shows folder tree | |
| 3 | Create / rename / delete folder | |
| 4 | Drag playlist to folder | |
| 5 | `Alt+Shift+P` overlay browse works | |
| 6 | `Alt+Shift+L` fuzzy search works | |
| 7 | Folder structure syncs (second browser profile) | |
| 8 | Uninstall does not delete YouTube playlists | |

## Development

```bash
npm run dev      # watch build
npm test         # unit tests
```
