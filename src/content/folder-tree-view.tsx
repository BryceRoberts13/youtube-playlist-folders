import type { FolderNode, PlaylistMeta, TreeNode } from "../types";

interface Props {
  root: FolderNode;
  meta: Record<string, PlaylistMeta>;
  collapsedFolderIds: ReadonlySet<string>;
  selectedFolderId?: string | null;
  selectedPlaylistId?: string | null;
  onFolderClick?: (folder: FolderNode) => void;
  onPlaylistSelect?: (playlistId: string) => void;
  onPlaylistClick?: (playlistId: string) => void;
  onDropPlaylist?: (playlistId: string, folderId: string) => void;
}

interface TreeNodeProps {
  node: TreeNode;
  depth: number;
  meta: Record<string, PlaylistMeta>;
  collapsedFolderIds: ReadonlySet<string>;
  selectedFolderId?: string | null;
  selectedPlaylistId?: string | null;
  onFolderClick?: (folder: FolderNode) => void;
  onPlaylistSelect?: (playlistId: string) => void;
  onPlaylistClick?: (playlistId: string) => void;
  onDropPlaylist?: (playlistId: string, folderId: string) => void;
}

function FolderTreeNode({
  node,
  depth,
  meta,
  collapsedFolderIds,
  selectedFolderId,
  selectedPlaylistId,
  onFolderClick,
  onPlaylistSelect,
  onPlaylistClick,
  onDropPlaylist,
}: TreeNodeProps) {
  const indentStyle = { marginLeft: `${depth * 14}px` };
  if (node.type === "playlist") {
    const itemMeta = meta[node.playlistId];
    const count = itemMeta?.videoCount;
    const countLabel = typeof count === "number" ? ` (${count})` : "";
    const missing = itemMeta?.missing === true;
    const selectedClass =
      node.playlistId === selectedPlaylistId ? " ypf-selected" : "";
    const missingClass = missing ? " ypf-missing" : "";
    return (
      <button
        type="button"
        class={`ypf-playlist ypf-indent${selectedClass}${missingClass}`}
        style={indentStyle}
        draggable={true}
        onDragStart={(e) => {
          e.dataTransfer?.setData("text/plain", node.playlistId);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        }}
        onClick={() => onPlaylistSelect?.(node.playlistId)}
        onDblClick={() => onPlaylistClick?.(node.playlistId)}
      >
        {itemMeta?.title ?? node.playlistId}
        {countLabel}
        {missing && <span class="ypf-missing-badge"> (missing)</span>}
      </button>
    );
  }

  const collapsed = collapsedFolderIds.has(node.id);
  const selectedClass = node.id === selectedFolderId ? " ypf-selected" : "";

  return (
    <div>
      <button
        type="button"
        class={`ypf-folder ypf-indent${selectedClass}`}
        style={indentStyle}
        onClick={() => onFolderClick?.(node)}
        onDragOver={(e) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        }}
        onDrop={(e) => {
          e.preventDefault();
          const playlistId = e.dataTransfer?.getData("text/plain");
          if (playlistId) onDropPlaylist?.(playlistId, node.id);
        }}
      >
        {collapsed ? "▸" : "▾"} {node.name}
      </button>
      {!collapsed &&
        node.children.map((child) => (
          <FolderTreeNode
            key={child.id}
            node={child}
            depth={depth + 1}
            meta={meta}
            collapsedFolderIds={collapsedFolderIds}
            selectedFolderId={selectedFolderId}
            selectedPlaylistId={selectedPlaylistId}
            onFolderClick={onFolderClick}
            onPlaylistSelect={onPlaylistSelect}
            onPlaylistClick={onPlaylistClick}
            onDropPlaylist={onDropPlaylist}
          />
        ))}
    </div>
  );
}

export function FolderTreeView({
  root,
  meta,
  collapsedFolderIds,
  selectedFolderId,
  selectedPlaylistId,
  onFolderClick,
  onPlaylistSelect,
  onPlaylistClick,
  onDropPlaylist,
}: Props) {
  return (
    <div>
      <FolderTreeNode
        node={root}
        depth={0}
        meta={meta}
        collapsedFolderIds={collapsedFolderIds}
        selectedFolderId={selectedFolderId}
        selectedPlaylistId={selectedPlaylistId}
        onFolderClick={onFolderClick}
        onPlaylistSelect={onPlaylistSelect}
        onPlaylistClick={onPlaylistClick}
        onDropPlaylist={onDropPlaylist}
      />
    </div>
  );
}
