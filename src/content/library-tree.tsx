import { render } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { loadState, onStateChanged, saveState } from "../store/sync-manager";
import { TreeStore } from "../store/tree-store";
import type { ExtensionState, FolderNode, NodeId, SortMode } from "../types";
import { importLibraryOnce } from "../youtube/refresh-playlists";
import { createAndFilePlaylist } from "./create-and-file-playlist";
import {
  CreatePlaylistModal,
  type CreatePlaylistResult,
} from "./create-playlist-modal";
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

function LibraryTreeApp() {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<NodeId | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<NodeId>>(
    () => new Set()
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const runImport = async () => {
    setImporting(true);
    setImportError(null);
    try {
      await importLibraryOnce();
      const next = await loadState();
      setState(next);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to import playlists";
      setImportError(message);
      console.warn("[ypf] failed to import playlists in library", err);
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      const initial = await loadState();
      if (!mounted) return;
      setState(initial);
      setSelectedFolderId(initial.root.id);
      setCollapsedFolderIds(collectCollapsedFolderIds(initial.root));
      if (!initial.prefs.libraryImported) await runImport();
    };

    bootstrap().catch((err) => {
      console.warn("[ypf] failed to initialize library tree", err);
    });

    const unsubscribe = onStateChanged((next) => {
      if (!mounted) return;
      setState(next);
      setCollapsedFolderIds(collectCollapsedFolderIds(next.root));
      setSelectedFolderId((prev) =>
        prev && findFolder(next.root, prev) ? prev : next.root.id
      );
      setSelectedPlaylistId((prev) =>
        prev && next.meta[prev] ? prev : null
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
    const willCollapse = !collapsedFolderIds.has(folder.id);
    setSelectedFolderId(folder.id);
    setSelectedPlaylistId(null);
    setCollapsedFolderIds((prev) => {
      const next = new Set(prev);
      if (willCollapse) next.add(folder.id);
      else next.delete(folder.id);
      return next;
    });
    void mutateState((store) => {
      store.setFolderCollapsed(folder.id, willCollapse);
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
      setSelectedPlaylistId(null);
    });
  };

  const onCreatePlaylistSubmit = async (result: CreatePlaylistResult) => {
    if (!state) return;
    setCreateBusy(true);
    setCreateError(null);
    try {
      const { next, playlistId } = await createAndFilePlaylist(state, result);
      setState(next);
      await saveState(next);
      setSelectedPlaylistId(playlistId);
      if (result.folderId) setSelectedFolderId(result.folderId);
      setCreateOpen(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const onRenameFolder = async () => {
    if (!selectedFolder || selectedFolder.id === state?.root.id) return;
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
      setSelectedPlaylistId(null);
    });
  };

  const onRemoveFromTree = async () => {
    if (!selectedPlaylistId) return;
    const title = state?.meta[selectedPlaylistId]?.title ?? selectedPlaylistId;
    const ok = window.confirm(`Remove "${title}" from the folder tree?`);
    if (!ok) return;

    const playlistId = selectedPlaylistId;
    await mutateState((store) => {
      store.removePlaylistFromTree(playlistId);
      setSelectedPlaylistId(null);
    });
  };

  const sortMode: SortMode = state?.prefs.sortMode ?? "custom";

  const onSortModeChange = async (mode: SortMode) => {
    if (!state) return;
    const next: ExtensionState = {
      ...state,
      revision: state.revision + 1,
      prefs: { ...state.prefs, sortMode: mode },
    };
    setState(next);
    await saveState(next);
  };

  if (!state) return <div class="ypf-panel ypf-library-panel">Loading…</div>;

  const playlistCount = Object.keys(state.meta).length;

  return (
    <div class="ypf-panel ypf-library-panel">
      {(importing || importError || playlistCount === 0) && (
        <section class="ypf-sync-status">
          {importing && <p>Importing your YouTube playlists…</p>}
          {!importing && importError && (
            <p class="ypf-sync-error">
              Could not import playlists: {importError}
            </p>
          )}
          {!importing && !importError && playlistCount === 0 && (
            <p>
              {state.prefs.libraryImported
                ? "No playlists yet."
                : "Importing your YouTube playlists…"}
            </p>
          )}
          {!importing && importError && (
            <button type="button" class="ypf-btn ypf-sync-button" onClick={() => void runImport()}>
              Retry import
            </button>
          )}
        </section>
      )}

      <FolderToolbar
        selectedFolder={selectedFolder}
        rootFolderId={state.root.id}
        selectedPlaylistId={selectedPlaylistId}
        sortMode={sortMode}
        onCreateFolder={onCreateFolder}
        onCreatePlaylist={() => {
          setCreateError(null);
          setCreateOpen(true);
        }}
        onRenameFolder={onRenameFolder}
        onDeleteFolder={onDeleteFolder}
        onSortModeChange={onSortModeChange}
        onRemoveFromTree={onRemoveFromTree}
      />

      <FolderTreeView
        root={state.root}
        meta={state.meta}
        sortMode={sortMode}
        collapsedFolderIds={collapsedFolderIds}
        selectedFolderId={selectedFolderId}
        selectedPlaylistId={selectedPlaylistId}
        onFolderClick={toggleFolder}
        onPlaylistSelect={setSelectedPlaylistId}
        onPlaylistClick={(playlistId) => {
          window.location.href = playlistUrl(playlistId);
        }}
        onDropPlaylist={(playlistId, folderId, insertIndex) => {
          void mutateState((store) => {
            store.movePlaylist(playlistId, folderId, insertIndex);
          });
        }}
        onDropFolder={(folderId, targetFolderId, insertIndex) => {
          void mutateState((store) => {
            store.moveFolder(folderId, targetFolderId, insertIndex);
          });
        }}
      />

      {createOpen && (
        <CreatePlaylistModal
          root={state.root}
          busy={createBusy}
          error={createError}
          onCancel={() => {
            if (createBusy) return;
            setCreateOpen(false);
            setCreateError(null);
          }}
          onCreate={(result) => void onCreatePlaylistSubmit(result)}
        />
      )}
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
  host.style.display = "block";
  host.style.width = "100%";
  host.style.boxSizing = "border-box";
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
