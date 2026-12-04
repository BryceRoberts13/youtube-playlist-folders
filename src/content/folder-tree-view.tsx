import { Fragment } from "preact";
import type { FolderNode, PlaylistMeta, SortMode, TreeNode } from "../types";
import { sortTreeChildren } from "../store/tree-sort";
import {
  clearDropIndicators,
  folderDropMode,
  insertIndexFromPointer,
  insertSideFromPointer,
  setInsertSideIndicator,
  setNestDropIndicator,
  shouldClearOnDragLeave,
} from "./insert-index-from-pointer";
import { PlaylistCard } from "./playlist-card";

const FOLDER_DRAG_TYPE = "application/x-ypf-folder-id";

interface Props {
  root: FolderNode;
  meta: Record<string, PlaylistMeta>;
  sortMode: SortMode;
  collapsedFolderIds: ReadonlySet<string>;
  selectedFolderId?: string | null;
  selectedPlaylistId?: string | null;
  onFolderClick?: (folder: FolderNode) => void;
  onPlaylistSelect?: (playlistId: string) => void;
  onPlaylistClick?: (playlistId: string) => void;
  onDropPlaylist?: (playlistId: string, folderId: string, insertIndex?: number) => void;
  onDropFolder?: (folderId: string, targetFolderId: string, insertIndex?: number) => void;
}

interface TreeNodeProps {
  node: TreeNode;
  rootFolderId: string;
  parentFolderId: string;
  meta: Record<string, PlaylistMeta>;
  sortMode: SortMode;
  collapsedFolderIds: ReadonlySet<string>;
  selectedFolderId?: string | null;
  selectedPlaylistId?: string | null;
  insertIndex?: number;
  dropBeforeEnabled?: boolean;
  gridLayout?: boolean;
  onFolderClick?: (folder: FolderNode) => void;
  onPlaylistSelect?: (playlistId: string) => void;
  onPlaylistClick?: (playlistId: string) => void;
  onDropPlaylist?: (playlistId: string, folderId: string, insertIndex?: number) => void;
  onDropFolder?: (folderId: string, targetFolderId: string, insertIndex?: number) => void;
}

interface InsertDropZoneProps {
  insertIndex: number;
  parentFolderId: string;
  onDropPlaylist?: (playlistId: string, folderId: string, insertIndex?: number) => void;
  onDropFolder?: (folderId: string, targetFolderId: string, insertIndex?: number) => void;
}

interface FolderChildrenProps {
  folderId: string;
  rootFolderId: string;
  children: TreeNode[];
  meta: Record<string, PlaylistMeta>;
  sortMode: SortMode;
  collapsedFolderIds: ReadonlySet<string>;
  selectedFolderId?: string | null;
  selectedPlaylistId?: string | null;
  onFolderClick?: (folder: FolderNode) => void;
  onPlaylistSelect?: (playlistId: string) => void;
  onPlaylistClick?: (playlistId: string) => void;
  onDropPlaylist?: (playlistId: string, folderId: string, insertIndex?: number) => void;
  onDropFolder?: (folderId: string, targetFolderId: string, insertIndex?: number) => void;
}

type ChildSegment =
  | { kind: "playlists"; nodes: Array<{ node: TreeNode; index: number }> }
  | { kind: "folder"; node: TreeNode; index: number };

/** Saved playlists stay visible. A legacy `missing` flag does not hide them. */
export function isShownInTree(
  node: TreeNode,
  _meta: Record<string, PlaylistMeta>
): boolean {
  return node.type === "folder" || node.type === "playlist";
}

function groupChildren(children: TreeNode[]): ChildSegment[] {
  const segments: ChildSegment[] = [];
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type === "folder") {
      segments.push({ kind: "folder", node: child, index: i });
      continue;
    }
    const last = segments[segments.length - 1];
    if (last?.kind === "playlists") {
      last.nodes.push({ node: child, index: i });
    } else {
      segments.push({ kind: "playlists", nodes: [{ node: child, index: i }] });
    }
  }
  return segments;
}

function InsertDropZone({
  insertIndex,
  parentFolderId,
  onDropPlaylist,
  onDropFolder,
}: InsertDropZoneProps) {
  return (
    <div
      class="ypf-insert-zone ypf-insert-zone-full"
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        e.currentTarget.classList.add("ypf-insert-zone-active");
      }}
      onDragLeave={(e) => {
        e.currentTarget.classList.remove("ypf-insert-zone-active");
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.classList.remove("ypf-insert-zone-active");
        const droppedFolderId = e.dataTransfer?.getData(FOLDER_DRAG_TYPE);
        if (droppedFolderId) {
          onDropFolder?.(droppedFolderId, parentFolderId, insertIndex);
          return;
        }
        const playlistId = e.dataTransfer?.getData("text/plain");
        if (playlistId) onDropPlaylist?.(playlistId, parentFolderId, insertIndex);
      }}
    />
  );
}

function FolderChildren({
  folderId,
  rootFolderId,
  children,
  meta,
  sortMode,
  collapsedFolderIds,
  selectedFolderId,
  selectedPlaylistId,
  onFolderClick,
  onPlaylistSelect,
  onPlaylistClick,
  onDropPlaylist,
  onDropFolder,
}: FolderChildrenProps) {
  const allowInsertZones = sortMode === "custom";
  const sortedChildren = sortTreeChildren(children, sortMode, meta);
  const segments = groupChildren(sortedChildren);

  if (sortedChildren.length === 0 && !allowInsertZones) return null;

  return (
    <div class="ypf-children-grid">
      {segments.map((segment) => {
        if (segment.kind === "playlists") {
          const visiblePlaylists = segment.nodes.filter(({ node }) =>
            isShownInTree(node, meta)
          );
          if (visiblePlaylists.length === 0) return null;
          const firstIndex = visiblePlaylists[0].index;

          return (
            <Fragment key={visiblePlaylists[0].node.id}>
              {allowInsertZones && (
                <InsertDropZone
                  insertIndex={firstIndex}
                  parentFolderId={folderId}
                  onDropPlaylist={onDropPlaylist}
                  onDropFolder={onDropFolder}
                />
              )}
              <div class="ypf-playlist-grid">
                {visiblePlaylists.map(({ node: playlistNode, index }) => (
                  <FolderTreeNode
                    key={playlistNode.id}
                    node={playlistNode}
                    rootFolderId={rootFolderId}
                    parentFolderId={folderId}
                    meta={meta}
                    sortMode={sortMode}
                    collapsedFolderIds={collapsedFolderIds}
                    selectedFolderId={selectedFolderId}
                    selectedPlaylistId={selectedPlaylistId}
                    insertIndex={index}
                    dropBeforeEnabled={allowInsertZones}
                    gridLayout={true}
                    onFolderClick={onFolderClick}
                    onPlaylistSelect={onPlaylistSelect}
                    onPlaylistClick={onPlaylistClick}
                    onDropPlaylist={onDropPlaylist}
                    onDropFolder={onDropFolder}
                  />
                ))}
              </div>
            </Fragment>
          );
        }

        const firstIndex = segment.index;
        return (
          <Fragment key={segment.node.id}>
            {allowInsertZones && (
              <InsertDropZone
                insertIndex={firstIndex}
                parentFolderId={folderId}
                onDropPlaylist={onDropPlaylist}
                onDropFolder={onDropFolder}
              />
            )}
            <div class="ypf-folder-item">
              <FolderTreeNode
                node={segment.node}
                rootFolderId={rootFolderId}
                parentFolderId={folderId}
                meta={meta}
                sortMode={sortMode}
                collapsedFolderIds={collapsedFolderIds}
                selectedFolderId={selectedFolderId}
                selectedPlaylistId={selectedPlaylistId}
                insertIndex={firstIndex}
                dropBeforeEnabled={allowInsertZones}
                onFolderClick={onFolderClick}
                onPlaylistSelect={onPlaylistSelect}
                onPlaylistClick={onPlaylistClick}
                onDropPlaylist={onDropPlaylist}
                onDropFolder={onDropFolder}
              />
            </div>
          </Fragment>
        );
      })}
      {allowInsertZones && (
        <InsertDropZone
          insertIndex={sortedChildren.length}
          parentFolderId={folderId}
          onDropPlaylist={onDropPlaylist}
          onDropFolder={onDropFolder}
        />
      )}
    </div>
  );
}

function FolderTreeNode({
  node,
  rootFolderId,
  parentFolderId,
  meta,
  sortMode,
  collapsedFolderIds,
  selectedFolderId,
  selectedPlaylistId,
  insertIndex,
  dropBeforeEnabled = false,
  gridLayout = false,
  onFolderClick,
  onPlaylistSelect,
  onPlaylistClick,
  onDropPlaylist,
  onDropFolder,
}: TreeNodeProps) {
  if (node.type === "playlist") {
    const card = (
      <PlaylistCard
        playlistId={node.playlistId}
        meta={meta[node.playlistId]}
        selected={node.playlistId === selectedPlaylistId}
        draggable={true}
        dropBeforeEnabled={dropBeforeEnabled}
        insertIndex={insertIndex}
        onDropBefore={(playlistId, index) =>
          onDropPlaylist?.(playlistId, parentFolderId, index)
        }
        onDropFolderBefore={(folderId, index) =>
          onDropFolder?.(folderId, parentFolderId, index)
        }
        onSelect={() => onPlaylistSelect?.(node.playlistId)}
        onOpen={() => onPlaylistClick?.(node.playlistId)}
      />
    );

    if (gridLayout) return card;

    return <div class="ypf-tree-item">{card}</div>;
  }

  const collapsed = collapsedFolderIds.has(node.id);
  const stateClasses = [
    node.id === selectedFolderId ? "ypf-selected" : "",
    collapsed ? "ypf-folder-collapsed" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const draggable = node.id !== rootFolderId;
  const siblingReorderEnabled = dropBeforeEnabled && insertIndex !== undefined;
  const dropMode = folderDropMode({
    collapsed,
    siblingReorderEnabled,
  });

  const handleNestIntoFolder = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    if (target instanceof HTMLElement) clearDropIndicators(target);
    const droppedFolderId = e.dataTransfer?.getData(FOLDER_DRAG_TYPE);
    if (droppedFolderId) {
      onDropFolder?.(droppedFolderId, node.id);
      return;
    }
    const playlistId = e.dataTransfer?.getData("text/plain");
    if (playlistId) onDropPlaylist?.(playlistId, node.id);
  };

  const handleFolderDropBefore = (e: DragEvent) => {
    if (!siblingReorderEnabled || insertIndex === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    let nextIndex = insertIndex;
    if (target instanceof HTMLElement) {
      clearDropIndicators(target);
      nextIndex = insertIndexFromPointer(
        insertIndex,
        e,
        target.getBoundingClientRect(),
        "y"
      );
    }
    const droppedFolderId = e.dataTransfer?.getData(FOLDER_DRAG_TYPE);
    if (droppedFolderId) {
      onDropFolder?.(droppedFolderId, parentFolderId, nextIndex);
      return;
    }
    const playlistId = e.dataTransfer?.getData("text/plain");
    if (playlistId) onDropPlaylist?.(playlistId, parentFolderId, nextIndex);
  };

  return (
    <div class="ypf-folder-branch">
      <button
        type="button"
        class={`ypf-folder${stateClasses ? ` ${stateClasses}` : ""}`}
        draggable={draggable}
        onClick={() => onFolderClick?.(node)}
        onDragStart={(e) => {
          if (!draggable) {
            e.preventDefault();
            return;
          }
          e.dataTransfer?.setData(FOLDER_DRAG_TYPE, node.id);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
          const target = e.currentTarget;
          if (!(target instanceof HTMLElement)) return;
          if (dropMode === "sibling") {
            const side = insertSideFromPointer(e, target.getBoundingClientRect(), "y");
            setInsertSideIndicator(target, side);
            return;
          }
          setNestDropIndicator(target);
        }}
        onDragLeave={(e) => {
          const target = e.currentTarget;
          if (!(target instanceof HTMLElement)) return;
          if (!shouldClearOnDragLeave(target, e.relatedTarget)) return;
          clearDropIndicators(target);
        }}
        onDrop={(e) => {
          if (dropMode === "sibling") {
            handleFolderDropBefore(e);
            return;
          }
          handleNestIntoFolder(e);
        }}
      >
        <span class="ypf-folder-chevron" aria-hidden="true">
          {collapsed ? "▸" : "▾"}
        </span>
        <span class="ypf-folder-name">{node.name}</span>
      </button>
      {!collapsed && (
        <FolderChildren
          folderId={node.id}
          rootFolderId={rootFolderId}
          children={node.children}
          meta={meta}
          sortMode={sortMode}
          collapsedFolderIds={collapsedFolderIds}
          selectedFolderId={selectedFolderId}
          selectedPlaylistId={selectedPlaylistId}
          onFolderClick={onFolderClick}
          onPlaylistSelect={onPlaylistSelect}
          onPlaylistClick={onPlaylistClick}
          onDropPlaylist={onDropPlaylist}
          onDropFolder={onDropFolder}
        />
      )}
    </div>
  );
}

export function FolderTreeView({
  root,
  meta,
  sortMode,
  collapsedFolderIds,
  selectedFolderId,
  selectedPlaylistId,
  onFolderClick,
  onPlaylistSelect,
  onPlaylistClick,
  onDropPlaylist,
  onDropFolder,
}: Props) {
  return (
    <div
      class="ypf-tree-root"
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      }}
      onDrop={(e) => {
        e.preventDefault();
        const droppedFolderId = e.dataTransfer?.getData(FOLDER_DRAG_TYPE);
        if (droppedFolderId) {
          onDropFolder?.(droppedFolderId, root.id);
          return;
        }
        const playlistId = e.dataTransfer?.getData("text/plain");
        if (playlistId) onDropPlaylist?.(playlistId, root.id);
      }}
    >
      <FolderChildren
        folderId={root.id}
        rootFolderId={root.id}
        children={root.children}
        meta={meta}
        sortMode={sortMode}
        collapsedFolderIds={collapsedFolderIds}
        selectedFolderId={selectedFolderId}
        selectedPlaylistId={selectedPlaylistId}
        onFolderClick={onFolderClick}
        onPlaylistSelect={onPlaylistSelect}
        onPlaylistClick={onPlaylistClick}
        onDropPlaylist={onDropPlaylist}
        onDropFolder={onDropFolder}
      />
    </div>
  );
}
