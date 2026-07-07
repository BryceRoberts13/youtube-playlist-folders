import { render } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { loadState, onStateChanged, saveState } from "../store/sync-manager";
import { TreeStore } from "../store/tree-store";
import type {
  ExtensionState,
  FolderNode,
  NodeId,
  PlaylistMeta,
} from "../types";
import { fetchUserPlaylists, toMeta } from "../youtube/innertube-client";
import { FolderToolbar } from "./folder-toolbar";
import { FolderTreeView } from "./folder-tree-view";
import styles from "./styles.css?inline";

const LIBRARY_ROOT_ID = "ypf-library-root";
const HIDDEN_NATIVE_CLASS = "ypf-hidden-native";

function collectCollapsedFolderIds(root: FolderNode): Set<NodeId> {
  const ids = new Set<NodeId>();
  const walk = (folder: FolderNode) => {
    if (folder.collapsed) ids.add(folder.id);
    for (const child of folder.children) {
      if (child.type === "folder") walk(child);
    }
  };
  walk(root);
  return ids;
}

function findFolder(root: FolderNode, id: NodeId): FolderNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    if (child.type !== "folder") continue;
    const found = findFolder(child, id);
    if (found) return found;
  }
  return null;
}

function collectTreePlaylistIds(root: FolderNode): Set<string> {
  const ids = new Set<string>();
  const walk = (folder: FolderNode) => {
    for (const child of folder.children) {
      if (child.type === "playlist") ids.add(child.playlistId);
      if (child.type === "folder") walk(child);
    }
  };
  walk(root);
  return ids;
}

function playlistUrl(playlistId: string): string {
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

function findLibrarySection(): HTMLElement | null {
  const selectors = [
    "ytd-rich-grid-renderer",
    "ytd-browse #contents ytd-rich-grid-renderer",
    "ytd-section-list-renderer",
  ];
  for (const selector of selectors) {
    const match = document.querySelector(selector);
    if (!(match instanceof HTMLElement)) continue;
    const section =
      match.closest("ytd-item-section-renderer, ytd-section-list-renderer") ??
      match.parentElement;
    if (section instanceof HTMLElement) return section;
    return match;
  }
  return null;
}

function mergeFetchedPlaylists(
  state: ExtensionState,
  parsed: Awaited<ReturnType<typeof fetchUserPlaylists>>
): ExtensionState {
  const next: ExtensionState = structuredClone(state);
  const incomingMeta = toMeta(parsed);
  const treePlaylistIds = collectTreePlaylistIds(next.root);
  let changed = false;

  for (const id of Object.keys(incomingMeta)) {
    const existing = next.meta[id];
    const incoming = incomingMeta[id];
    if (
      !existing ||
      existing.title !== incoming.title ||
      existing.videoCount !== incoming.videoCount ||
      existing.thumbnailUrl !== incoming.thumbnailUrl
    ) {
      next.meta[id] = incoming as PlaylistMeta;
      changed = true;
    }
    if (!treePlaylistIds.has(id) && !next.unfiled.includes(id)) {
      next.unfiled.push(id);
      changed = true;
    }
  }

  return changed ? next : state;
}

function LibraryTreeApp() {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<NodeId | null>(null);
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<NodeId>>(
    () => new Set()
  );

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      const initial = await loadState();
      if (!mounted) return;
      setState(initial);
      setSelectedFolderId(initial.root.id);
      setCollapsedFolderIds(collectCollapsedFolderIds(initial.root));

      try {
        const playlists = await fetchUserPlaylists();
        if (!mounted) return;
        const merged = mergeFetchedPlaylists(initial, playlists);
        if (merged !== initial) {
          setState(merged);
          await saveState(merged);
        }
      } catch (err) {
        console.warn("[ypf] failed to sync playlists in library", err);
      }
    };

    bootstrap().catch((err) => {
      console.warn("[ypf] failed to initialize library tree", err);
    });

    const unsubscribe = onStateChanged((next) => {
      if (!mounted) return;
      setState(next);
      setSelectedFolderId((prev) =>
        prev && findFolder(next.root, prev) ? prev : next.root.id
      );
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const selectedFolder = useMemo(() => {
    if (!state || !selectedFolderId) return null;
    return findFolder(state.root, selectedFolderId);
  }, [state, selectedFolderId]);

  const toggleFolder = (folder: FolderNode) => {
    setSelectedFolderId(folder.id);
    setCollapsedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(folder.id)) next.delete(folder.id);
      else next.add(folder.id);
      return next;
    });
  };

  const mutateState = async (mutator: (store: TreeStore) => void) => {
    if (!state) return;
    const store = new TreeStore(state);
    mutator(store);
    const next = store.getState();
    setState(next);
    await saveState(next);
  };

  const onCreateFolder = async () => {
    if (!state) return;
    const rawName = window.prompt("Folder name?");
    const name = rawName?.trim();
    if (!name) return;

    const parentId = selectedFolderId ?? state.root.id;
    await mutateState((store) => {
      const folder = store.createFolder(parentId, name);
      setSelectedFolderId(folder.id);
    });
  };

  const onRenameFolder = async () => {
    if (!selectedFolder) return;
    const rawName = window.prompt("Rename folder", selectedFolder.name);
    const name = rawName?.trim();
    if (!name || name === selectedFolder.name) return;
    await mutateState((store) => {
      store.renameFolder(selectedFolder.id, name);
    });
  };

  const onDeleteFolder = async () => {
    if (!state || !selectedFolder) return;
    if (selectedFolder.id === state.root.id) {
      window.alert("Root folder cannot be deleted.");
      return;
    }
    const ok = window.confirm(`Delete folder "${selectedFolder.name}"?`);
    if (!ok) return;

    await mutateState((store) => {
      store.deleteFolder(selectedFolder.id);
      setSelectedFolderId(state.root.id);
    });
  };

  if (!state) return <div class="ypf-panel ypf-library-panel">Loading…</div>;

  return (
    <div class="ypf-panel ypf-library-panel">
      <FolderToolbar
        selectedFolder={selectedFolder}
        rootFolderId={state.root.id}
        onCreateFolder={onCreateFolder}
        onRenameFolder={onRenameFolder}
        onDeleteFolder={onDeleteFolder}
      />

      <FolderTreeView
        root={state.root}
        meta={state.meta}
        collapsedFolderIds={collapsedFolderIds}
        selectedFolderId={selectedFolderId}
        onFolderClick={toggleFolder}
        onPlaylistClick={(playlistId) => {
          window.location.href = playlistUrl(playlistId);
        }}
        onDropPlaylist={(playlistId, folderId) => {
          void mutateState((store) => {
            store.movePlaylist(playlistId, folderId);
          });
        }}
      />

      <section class="ypf-unfiled">
        <h3>Unfiled</h3>
        {state.unfiled.length === 0 && <p>No unfiled playlists.</p>}
        {state.unfiled.map((playlistId) => {
          const itemMeta = state.meta[playlistId];
          const count = itemMeta?.videoCount;
          const countLabel = typeof count === "number" ? ` (${count})` : "";
          return (
            <button
              key={playlistId}
              type="button"
              class="ypf-playlist"
              onClick={() => {
                window.location.href = playlistUrl(playlistId);
              }}
            >
              {itemMeta?.title ?? playlistId}
              {countLabel}
            </button>
          );
        })}
      </section>
    </div>
  );
}

export function mountLibraryTree(): void {
  if (document.getElementById(LIBRARY_ROOT_ID)) return;

  const nativeSection = findLibrarySection();
  if (!nativeSection || !nativeSection.parentElement) return;

  nativeSection.classList.add(HIDDEN_NATIVE_CLASS);
  nativeSection.style.display = "none";

  const host = document.createElement("div");
  host.id = LIBRARY_ROOT_ID;
  nativeSection.parentElement.insertBefore(host, nativeSection);

  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = styles;
  shadow.appendChild(style);

  const mount = document.createElement("div");
  mount.className = "ypf-library-mount";
  shadow.appendChild(mount);

  render(<LibraryTreeApp />, mount);
}
