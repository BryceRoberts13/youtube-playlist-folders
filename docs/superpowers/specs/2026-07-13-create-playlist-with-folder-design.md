# Create playlist with folder assignment

**Date:** 2026-07-13  
**Status:** Approved  
**Scope:** Add playlist creation from the extension playlist UI and from YouTube’s native New playlist dialog, with optional immediate folder assignment.

## Problem

The extension organizes existing YouTube playlists into folders but cannot create playlists. Users must create via YouTube, wait for sync, then drag into a folder. Creating should support assigning a folder immediately from both the extension and YouTube’s create dialog.

## Goals

- Add a **+ Playlist** control in the playlist/folder UI.
- Create playlists with Title, Visibility, Collaborate, and Folder.
- Folder defaults to **None (root)**; user must explicitly pick a folder.
- Support both extension create UI and YouTube’s native New playlist dialog (inject Folder).
- Non-destructive: failures after YouTube creates a playlist must not delete it.

## Non-goals

- Invite collaborators UI beyond passing the collaborate flag to create when supported.
- Creating folders from inside the create dialog.
- Changing drag-and-drop, search, or save-to-playlist folder injection beyond what’s needed for create.

## Approach

**Dual UI, shared filing** (chosen over “button only opens YouTube dialog” and “post-create prompt only”):

1. Extension modal creates via Innertube, then files into the chosen folder.
2. Native YouTube dialog gets an injected Folder control; after create succeeds, we file the new playlist.
3. Shared helpers: flat folder options for pickers, and post-create filing into root or a folder.

## Architecture

```
+ Playlist (FolderToolbar)
        │
        ▼
  CreatePlaylistModal ──► CREATE_PLAYLIST (background) ──► Innertube playlist/create
        │                                                      │
        └──────── fileNewPlaylist(id, folderId|null) ◄─────────┘

YouTube New playlist dialog
        │
        ▼
  create-dialog enhancer (inject Folder)
        │
        ▼
  detect new playlistId ──► fileNewPlaylist(id, folderId|null)
```

### Shared pieces

- **Folder options:** flatten the folder tree for `<select>` (id, label with indentation/breadcrumb). Include a **None (root)** sentinel.
- **`fileNewPlaylist(playlistId, folderId | null)`:**  
  - `null` / None → file in root (same as current sync behavior for new playlists).  
  - folder id → place under that folder via existing tree move/file APIs.  
  - Also upsert `meta` for title/thumbnail when known.
- **Create API messaging:** extend content ↔ background messaging (same auth cookie + Authorization pattern as `FETCH_USER_PLAYLISTS`).

## UI

### Toolbar

- Add **+ Playlist** next to **+ Folder** on shared `FolderToolbar`.
- Appears in overlay browse (`BrowsePane`) and `/feed/playlists` library tree (`LibraryTree`).

### Extension create modal

Dark dialog consistent with existing `ypf-*` overlay styling:

| Field | Behavior |
| --- | --- |
| Title | Required; Create disabled while empty/whitespace |
| Visibility | Private / Unlisted / Public |
| Folder | Default **None (root)**; flat list of all folders |
| Collaborate | Toggle, off by default |
| Actions | Cancel, Create |

### YouTube native New playlist dialog

- Content-script enhancer (MutationObserver pattern like `save-dialog.ts`).
- Inject a Folder row between Visibility and Collaborate when present; otherwise place above action buttons.
- Same options and default as the extension modal.
- Style to blend with YouTube’s dialog.

## Create + filing flow

### Extension path

1. User opens modal from **+ Playlist**, fills fields, clicks Create.
2. Background handles `CREATE_PLAYLIST` with title, privacy status, collaborate flag.
3. On success: upsert meta, `fileNewPlaylist`, close modal, select the new playlist in the tree when practical.
4. On failure: keep modal open; show short inline error.

### Native YouTube path

1. Watch for New playlist dialog appearance.
2. Inject Folder control; keep selection for that dialog instance.
3. After successful create: resolve new `playlistId` (prefer response/network interception; fallback: refresh playlists and match newest by title).
4. If Folder ≠ None, file into that folder; if None, leave default sync/root behavior.
5. If YouTube created the playlist but filing/id resolution fails: non-blocking warning; playlist remains on YouTube and can be filed later via drag-and-drop.

### Collaborate

- Pass through to Innertube create when the endpoint supports it.
- If not cleanly supported: keep the toggle in the UI for parity; no-op without invite UI in v1. Document behavior in implementation notes/tests.

## Error handling

| Case | Behavior |
| --- | --- |
| Empty title | Create disabled |
| Not signed in / API error | Inline error in extension modal |
| Native create OK, file/id fail | Playlist kept; optional short warning |
| Unknown folder id | Extension modal: inline error, do not create. Native path after create: file to root and warn; do not crash |

## Testing

**Unit**

- Folder option list builder (ordering, None sentinel, nesting labels).
- `fileNewPlaylist`: None → root; chosen folder → that folder; meta upsert.
- Create message request/response shaping (and collaborate pass-through or documented no-op).

**DOM / integration (light)**

- Native injector adds Folder control into a fixture New playlist dialog.

**Manual QA**

- Create from toolbar into a specific folder.
- Create from toolbar with None → appears under root.
- Create from YouTube dialog into a folder.
- Create from YouTube dialog with None.
- Create fails when signed out (extension modal).

## Implementation sketch (for planning)

Likely touch points:

- `src/content/folder-toolbar.tsx` — **+ Playlist** button
- `src/content/browse-pane.tsx`, `src/content/library-tree.tsx` — wire modal + create handler
- New: create playlist modal component + styles
- New: native create-dialog enhancer (or extension of save-dialog patterns)
- `src/shared/messaging.ts`, `src/background/service-worker.ts` — `CREATE_PLAYLIST`
- `src/youtube/*` — Innertube create client
- `src/store/tree-store.ts` — filing helper if not already covered by `movePlaylist` / root file helpers
- Mount enhancer from `src/content/main.ts`

## Success criteria

- User can create a playlist from the extension playlist area without leaving the folder UI.
- User can assign a folder at create time in both extension and YouTube native dialogs.
- Folder defaults to None/root unless the user picks one.
- Existing folder tree, sync, and save-dialog behavior remain intact.
