export type NodeId = string;

export interface FolderNode {
  type: "folder";
  id: NodeId;
  name: string;
  children: TreeNode[];
  collapsed?: boolean;
}

export interface PlaylistNode {
  type: "playlist";
  id: NodeId;
  playlistId: string;
}

export type TreeNode = FolderNode | PlaylistNode;

/** How items are ordered in each folder. */
export type SortMode = "custom" | "name" | "updated" | "size";

export interface PlaylistMeta {
  playlistId: string;
  title: string;
  thumbnailUrl?: string;
  videoCount?: number;
  updatedAt: number;
  missing?: boolean;
}

export interface ExtensionState {
  schemaVersion: 1;
  revision: number;
  root: FolderNode;
  meta: Record<string, PlaylistMeta>;
  prefs: {
    libraryInjectEnabled: boolean;
    /** Set after the one-time YouTube library import. Membership stays local after this. */
    libraryImported?: boolean;
    lastOverlayPath?: NodeId[];
    sortMode?: SortMode;
  };
}
