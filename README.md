# YouTube Playlist Folders

Organize YouTube playlists into folders — a Chromium MV3 extension that adds a synced folder tree over your flat playlist list.

**Repo:** `~/Desktop/web-extensions/youtube-playlist-folders`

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
- **Folder CRUD** — create, rename, and delete folders; deleted folders move playlists back to the root
- **Drag-and-drop** — move playlists between folders on the library page and in the overlay
- **Sort** — custom order, name, recently updated, or playlist size
- **One-time import** — the first visit imports your YouTube playlists into the saved library. After that, the folder tree is the list of playlist ids. YouTube no longer adds, removes, or marks them missing
- **Save to playlist** — YouTube's save dialog lists your playlists under their folders
- **Create playlist** — **+ Playlist** in the folder UI, and a Folder field on YouTube's New playlist dialog. The new playlist is filed into the chosen folder, or the root when none is chosen
- **Remove from library** — removing a playlist drops it from the folder tree only. The YouTube playlist stays, and it is not imported again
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
| 9 | Save to playlist dialog groups playlists by folder | |
| 10 | **+ Playlist** creates a playlist in the chosen folder | |
| 11 | YouTube's New playlist dialog can file the new playlist into a folder | |
| 12 | Removing a playlist keeps it out of the tree after the one-time import | |

## Development

```bash
npm run dev      # watch build
npm test         # unit tests
```
