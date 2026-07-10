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

/** How items are ordered in each folder and the unfiled section. */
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
  unfiled: string[];
  meta: Record<string, PlaylistMeta>;
  prefs: {
    libraryInjectEnabled: boolean;
    lastOverlayPath?: NodeId[];
    sortMode?: SortMode;
  };
}
