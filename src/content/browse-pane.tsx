import { useEffect, useMemo, useState } from "preact/hooks";
import { onStateChanged, loadState, saveState } from "../store/sync-manager";
import { TreeStore } from "../store/tree-store";
import type { ExtensionState, FolderNode, NodeId } from "../types";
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
    setSelectedFolderId(folder.id);
    setSelectedPlaylistId(null);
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
      setSelectedPlaylistId(null);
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

  if (!state) return <div class="ypf-panel">Loading…</div>;

  return (
    <div class="ypf-panel">
      <FolderToolbar
        selectedFolder={selectedFolder}
        rootFolderId={state.root.id}
        selectedPlaylistId={selectedPlaylistId}
        meta={state.meta}
        onCreateFolder={onCreateFolder}
        onRenameFolder={onRenameFolder}
        onDeleteFolder={onDeleteFolder}
        onRemoveFromTree={onRemoveFromTree}
        onClose={onClose}
      />

      <FolderTreeView
        root={state.root}
        meta={state.meta}
        collapsedFolderIds={collapsedFolderIds}
        selectedFolderId={selectedFolderId}
        selectedPlaylistId={selectedPlaylistId}
        onFolderClick={toggleFolder}
        onPlaylistSelect={setSelectedPlaylistId}
        onPlaylistClick={(playlistId) => {
          window.location.href = `https://www.youtube.com/playlist?list=${playlistId}`;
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
                window.location.href = `https://www.youtube.com/playlist?list=${playlistId}`;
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
