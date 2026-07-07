import type { FolderNode, NodeId, PlaylistMeta } from "../types";

interface Props {
  selectedFolder: FolderNode | null;
  rootFolderId: NodeId;
  selectedPlaylistId?: string | null;
  meta?: Record<string, PlaylistMeta>;
  onCreateFolder: () => void;
  onRenameFolder: () => void;
  onDeleteFolder: () => void;
  onRemoveFromTree?: () => void;
  onClose?: () => void;
}

export function FolderToolbar({
  selectedFolder,
  rootFolderId,
  selectedPlaylistId,
  meta,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onRemoveFromTree,
  onClose,
}: Props) {
  const selectedMissing =
    selectedPlaylistId != null && meta?.[selectedPlaylistId]?.missing === true;

  return (
    <div class="ypf-toolbar">
      <h2>Playlist folders</h2>
      <div class="ypf-toolbar-buttons">
        <button type="button" onClick={onCreateFolder}>
          + Folder
        </button>
        <button type="button" onClick={onRenameFolder} disabled={!selectedFolder}>
          Rename
        </button>
        <button
          type="button"
          onClick={onDeleteFolder}
          disabled={!selectedFolder || selectedFolder.id === rootFolderId}
        >
          Delete
        </button>
        {selectedMissing && onRemoveFromTree && (
          <button type="button" onClick={onRemoveFromTree}>
            Remove from tree
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose}>
            Close (Esc)
          </button>
        )}
      </div>
    </div>
  );
}
