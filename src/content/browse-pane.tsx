import { useEffect, useMemo, useState } from "preact/hooks";
import { onStateChanged, loadState, saveState } from "../store/sync-manager";
import { TreeStore } from "../store/tree-store";
import type { ExtensionState, FolderNode, NodeId, SortMode } from "../types";
import { createAndFilePlaylist } from "./create-and-file-playlist";
import {
  CreatePlaylistModal,
  type CreatePlaylistResult,
} from "./create-playlist-modal";
import { FolderTreeView } from "./folder-tree-view";
import { FolderToolbar } from "./folder-toolbar";

interface Props {
  onClose?: () => void;
}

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

export function BrowsePane({ onClose }: Props) {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<NodeId | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<NodeId>>(
    () => new Set()
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    loadState().then((next) => {
      if (!mounted) return;
      setState(next);
      setSelectedFolderId(next.root.id);
      setCollapsedFolderIds(collectCollapsedFolderIds(next.root));
    });
    const unsubscribe = onStateChanged((next) => {
      if (!mounted) return;
      setState(next);
      setCollapsedFolderIds(collectCollapsedFolderIds(next.root));
      setSelectedFolderId((prev) => (prev && findFolder(next.root, prev) ? prev : next.root.id));
      setSelectedPlaylistId((prev) => (prev && next.meta[prev] ? prev : null));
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

  if (!state) return <div class="ypf-panel">Loading…</div>;

  return (
    <div class="ypf-panel">
      <FolderToolbar
        selectedFolder={selectedFolder}
        rootFolderId={state.root.id}
        selectedPlaylistId={selectedPlaylistId}
        sortMode={sortMode}
        meta={state.meta}
        onCreateFolder={onCreateFolder}
        onCreatePlaylist={() => {
          setCreateError(null);
          setCreateOpen(true);
        }}
        onRenameFolder={onRenameFolder}
        onDeleteFolder={onDeleteFolder}
        onSortModeChange={onSortModeChange}
        onRemoveFromTree={onRemoveFromTree}
        onClose={onClose}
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
          window.location.href = `https://www.youtube.com/playlist?list=${playlistId}`;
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
