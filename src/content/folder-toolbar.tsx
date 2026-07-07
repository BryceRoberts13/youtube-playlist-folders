import type { FolderNode, NodeId } from "../types";

interface Props {
  selectedFolder: FolderNode | null;
  rootFolderId: NodeId;
  onCreateFolder: () => void;
  onRenameFolder: () => void;
  onDeleteFolder: () => void;
  onClose?: () => void;
}

export function FolderToolbar({
  selectedFolder,
  rootFolderId,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onClose,
}: Props) {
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
        {onClose && (
          <button type="button" onClick={onClose}>
            Close (Esc)
          </button>
        )}
      </div>
    </div>
  );
}
