import type { FolderNode, PlaylistMeta, TreeNode } from "../types";

interface Props {
  root: FolderNode;
  meta: Record<string, PlaylistMeta>;
  collapsedFolderIds: ReadonlySet<string>;
  selectedFolderId?: string | null;
  onFolderClick?: (folder: FolderNode) => void;
  onPlaylistClick?: (playlistId: string) => void;
}

interface TreeNodeProps {
  node: TreeNode;
  depth: number;
  meta: Record<string, PlaylistMeta>;
  collapsedFolderIds: ReadonlySet<string>;
  selectedFolderId?: string | null;
  onFolderClick?: (folder: FolderNode) => void;
  onPlaylistClick?: (playlistId: string) => void;
}

function FolderTreeNode({
  node,
  depth,
  meta,
  collapsedFolderIds,
  selectedFolderId,
  onFolderClick,
  onPlaylistClick,
}: TreeNodeProps) {
  const indentStyle = { marginLeft: `${depth * 14}px` };
  if (node.type === "playlist") {
    const itemMeta = meta[node.playlistId];
    const count = itemMeta?.videoCount;
    const countLabel = typeof count === "number" ? ` (${count})` : "";
    return (
      <button
        type="button"
        class="ypf-playlist ypf-indent"
        style={indentStyle}
        onClick={() => onPlaylistClick?.(node.playlistId)}
      >
        {itemMeta?.title ?? node.playlistId}
        {countLabel}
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
            onFolderClick={onFolderClick}
            onPlaylistClick={onPlaylistClick}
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
  onFolderClick,
  onPlaylistClick,
}: Props) {
  return (
    <div>
      <FolderTreeNode
        node={root}
        depth={0}
        meta={meta}
        collapsedFolderIds={collapsedFolderIds}
        selectedFolderId={selectedFolderId}
        onFolderClick={onFolderClick}
        onPlaylistClick={onPlaylistClick}
      />
    </div>
  );
}
