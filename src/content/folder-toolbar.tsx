import type { FolderNode, NodeId, SortMode } from "../types";
import { SORT_MODE_LABELS } from "../store/tree-sort";

interface Props {
  selectedFolder: FolderNode | null;
  rootFolderId: NodeId;
  selectedPlaylistId?: string | null;
  sortMode: SortMode;
  onCreateFolder: () => void;
  onCreatePlaylist?: () => void;
  onRenameFolder: () => void;
  onDeleteFolder: () => void;
  onSortModeChange: (mode: SortMode) => void;
  onRemoveFromTree?: () => void;
  onClose?: () => void;
}

export function FolderToolbar({
  selectedFolder,
  rootFolderId,
  selectedPlaylistId,
  sortMode,
  onCreateFolder,
  onCreatePlaylist,
  onRenameFolder,
  onDeleteFolder,
  onSortModeChange,
  onRemoveFromTree,
  onClose,
}: Props) {
  return (
    <div class="ypf-toolbar">
      <h2>Playlist folders</h2>
      <div class="ypf-toolbar-buttons">
        <label class="ypf-sort-label">
          Sort
          <select
            class="ypf-sort-select"
            value={sortMode}
            onChange={(e) => onSortModeChange((e.currentTarget as HTMLSelectElement).value as SortMode)}
          >
            {(Object.keys(SORT_MODE_LABELS) as SortMode[]).map((mode) => (
              <option key={mode} value={mode}>
                {SORT_MODE_LABELS[mode]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" class="ypf-btn" onClick={onCreateFolder}>
          + Folder
        </button>
        {onCreatePlaylist && (
          <button type="button" class="ypf-btn" onClick={onCreatePlaylist}>
            + Playlist
          </button>
        )}
        <button
          type="button"
          class="ypf-btn"
          onClick={onRenameFolder}
          disabled={!selectedFolder || selectedFolder.id === rootFolderId}
        >
          Rename
        </button>
        <button
          type="button"
          class="ypf-btn"
          onClick={onDeleteFolder}
          disabled={!selectedFolder || selectedFolder.id === rootFolderId}
        >
          Delete
        </button>
        {selectedPlaylistId && onRemoveFromTree && (
          <button type="button" class="ypf-btn" onClick={onRemoveFromTree}>
            Remove from tree
          </button>
        )}
        {onClose && (
          <button type="button" class="ypf-btn" onClick={onClose}>
            Close (Esc)
          </button>
        )}
      </div>
    </div>
  );
}
