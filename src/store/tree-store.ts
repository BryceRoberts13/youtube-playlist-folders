import type { ExtensionState, FolderNode, NodeId, TreeNode } from "../types";

function uuid(): string {
  return crypto.randomUUID();
}

export function collectTreePlaylistIds(root: FolderNode): Set<string> {
  const ids = new Set<string>();
  const walk = (folder: FolderNode) => {
    for (const child of folder.children) {
      if (child.type === "playlist") ids.add(child.playlistId);
      if (child.type === "folder") walk(child);
    }
  };
  walk(root);
  return ids;
}

export function filePlaylistInRoot(state: ExtensionState, playlistId: string): boolean {
  const treeIds = collectTreePlaylistIds(state.root);
  if (treeIds.has(playlistId)) return false;
  state.root.children.push({ type: "playlist", id: uuid(), playlistId });
  state.unfiled = state.unfiled.filter((id) => id !== playlistId);
  return true;
}

export function migrateUnfiledToRoot(state: ExtensionState): ExtensionState {
  if (state.unfiled.length === 0) return state;
  const next = structuredClone(state);
  for (const id of state.unfiled) {
    filePlaylistInRoot(next, id);
  }
  next.unfiled = [];
  next.revision += 1;
  return next;
}

export class TreeStore {
  private state: ExtensionState;

  constructor(state: ExtensionState) {
    this.state = structuredClone(state);
  }

  getState(): ExtensionState {
    return structuredClone(this.state);
  }

  private bump(): void {
    this.state.revision += 1;
  }

  findFolder(id: NodeId): FolderNode | null {
    if (id === this.state.root.id) return this.state.root;
    const walk = (nodes: TreeNode[]): FolderNode | null => {
      for (const n of nodes) {
        if (n.type === "folder") {
          if (n.id === id) return n;
          const found = walk(n.children);
          if (found) return found;
        }
      }
      return null;
    };
    return walk(this.state.root.children);
  }

  private findPlaylistOwner(playlistId: string): FolderNode | null {
    const walk = (folder: FolderNode): FolderNode | null => {
      for (const child of folder.children) {
        if (child.type === "playlist" && child.playlistId === playlistId) return folder;
        if (child.type === "folder") {
          const found = walk(child);
          if (found) return found;
        }
      }
      return null;
    };
    return walk(this.state.root);
  }

  createFolder(parentId: NodeId, name: string): FolderNode {
    const parent = this.findFolder(parentId);
    if (!parent) throw new Error(`Parent folder ${parentId} not found`);
    const folder: FolderNode = {
      type: "folder",
      id: uuid(),
      name,
      children: [],
      collapsed: false,
    };
    parent.children.push(folder);
    this.bump();
    return folder;
  }

  renameFolder(id: NodeId, name: string): void {
    const folder = this.findFolder(id);
    if (!folder) throw new Error(`Folder ${id} not found`);
    folder.name = name;
    this.bump();
  }

  setFolderCollapsed(id: NodeId, collapsed: boolean): void {
    const folder = this.findFolder(id);
    if (!folder) throw new Error(`Folder ${id} not found`);
    folder.collapsed = collapsed;
    this.bump();
  }

  deleteFolder(id: NodeId): void {
    if (id === this.state.root.id) throw new Error("Cannot delete root");
    const parent = this.findParent(id);
    if (!parent) throw new Error(`Folder ${id} not found`);
    const idx = parent.children.findIndex((c) => c.type === "folder" && c.id === id);
    if (idx === -1) throw new Error(`Folder ${id} not found`);
    const folder = parent.children[idx] as FolderNode;
    const playlistIds = this.collectPlaylistIds(folder);
    parent.children.splice(idx, 1);
    for (const pid of playlistIds) {
      this.fileInRoot(pid);
    }
    this.bump();
  }

  private findParent(id: NodeId): FolderNode | null {
    const walk = (folder: FolderNode): FolderNode | null => {
      for (const child of folder.children) {
        if (child.type === "folder" && child.id === id) return folder;
        if (child.type === "folder") {
          const found = walk(child);
          if (found) return found;
        }
      }
      return null;
    };
    return walk(this.state.root);
  }

  private fileInRoot(playlistId: string): void {
    if (this.findPlaylistOwner(playlistId)) return;
    this.state.unfiled = this.state.unfiled.filter((id) => id !== playlistId);
    this.state.root.children.push({ type: "playlist", id: uuid(), playlistId });
  }

  private collectPlaylistIds(folder: FolderNode): string[] {
    const ids: string[] = [];
    const walk = (nodes: TreeNode[]) => {
      for (const n of nodes) {
        if (n.type === "playlist") ids.push(n.playlistId);
        else walk(n.children);
      }
    };
    walk(folder.children);
    return ids;
  }

  movePlaylistToFolder(playlistId: string, folderId: NodeId): void {
    const existing = this.findPlaylistOwner(playlistId);
    if (existing) throw new Error(`duplicate playlist ${playlistId}`);
    const folder = this.findFolder(folderId);
    if (!folder) throw new Error(`Folder ${folderId} not found`);
    const node = { type: "playlist" as const, id: uuid(), playlistId };
    folder.children.push(node);
    this.state.unfiled = this.state.unfiled.filter((id) => id !== playlistId);
    this.bump();
  }

  private isDescendantFolder(ancestorId: NodeId, descendantId: NodeId): boolean {
    const ancestor = this.findFolder(ancestorId);
    if (!ancestor) return false;
    const walk = (folder: FolderNode): boolean => {
      for (const child of folder.children) {
        if (child.type !== "folder") continue;
        if (child.id === descendantId) return true;
        if (walk(child)) return true;
      }
      return false;
    };
    return walk(ancestor);
  }

  moveFolder(folderId: NodeId, targetFolderId: NodeId, insertIndex?: number): void {
    if (folderId === this.state.root.id) throw new Error("Cannot move root");
    if (folderId === targetFolderId) return;

    const targetFolder = this.findFolder(targetFolderId);
    if (!targetFolder) throw new Error(`Folder ${targetFolderId} not found`);

    const parent = this.findParent(folderId);
    if (!parent) throw new Error(`Folder ${folderId} not found`);

    if (insertIndex === undefined) {
      if (this.isDescendantFolder(folderId, targetFolderId)) {
        throw new Error("Cannot move folder into its descendant");
      }
      if (parent.id === targetFolderId) return;

      const idx = parent.children.findIndex((c) => c.type === "folder" && c.id === folderId);
      if (idx === -1) throw new Error(`Folder ${folderId} not found`);

      const [folder] = parent.children.splice(idx, 1) as [FolderNode];
      targetFolder.children.push(folder);
      this.bump();
      return;
    }

    if (this.isDescendantFolder(folderId, targetFolderId)) {
      throw new Error("Cannot move folder into its descendant");
    }

    const idx = parent.children.findIndex((c) => c.type === "folder" && c.id === folderId);
    if (idx === -1) throw new Error(`Folder ${folderId} not found`);

    const sourceParentId = parent.id;
    const sourceIndex = idx;
    const [folder] = parent.children.splice(idx, 1) as [FolderNode];

    let index = insertIndex;
    if (sourceParentId === targetFolderId && sourceIndex < index) index -= 1;
    index = Math.max(0, Math.min(index, targetFolder.children.length));
    targetFolder.children.splice(index, 0, folder);
    this.bump();
  }

  movePlaylist(playlistId: string, targetFolderId: NodeId, insertIndex?: number): void {
    const targetFolder = this.findFolder(targetFolderId);
    if (!targetFolder) throw new Error(`Folder ${targetFolderId} not found`);

    const currentOwner = this.findPlaylistOwner(playlistId);
    if (currentOwner?.id === targetFolderId && insertIndex === undefined) return;

    let node: TreeNode;
    let sourceParentId: string | null = null;
    let sourceIndex = -1;

    if (currentOwner) {
      const idx = currentOwner.children.findIndex(
        (c) => c.type === "playlist" && c.playlistId === playlistId
      );
      if (idx === -1) throw new Error(`Playlist ${playlistId} not found`);
      sourceParentId = currentOwner.id;
      sourceIndex = idx;
      node = currentOwner.children[idx]!;
      currentOwner.children.splice(idx, 1);
    } else {
      this.state.unfiled = this.state.unfiled.filter((id) => id !== playlistId);
      node = { type: "playlist", id: uuid(), playlistId };
    }

    let index = insertIndex ?? targetFolder.children.length;
    if (sourceParentId === targetFolderId && sourceIndex !== -1 && insertIndex !== undefined) {
      if (sourceIndex < index) index -= 1;
    }
    index = Math.max(0, Math.min(index, targetFolder.children.length));
    targetFolder.children.splice(index, 0, node);
    this.bump();
  }

  reorderUnfiled(playlistId: string, insertIndex: number): void {
    const wasInUnfiled = this.state.unfiled.includes(playlistId);
    const currentOwner = this.findPlaylistOwner(playlistId);

    if (currentOwner) {
      currentOwner.children = currentOwner.children.filter(
        (c) => !(c.type === "playlist" && c.playlistId === playlistId)
      );
    }

    let oldIdx = -1;
    if (wasInUnfiled) {
      oldIdx = this.state.unfiled.indexOf(playlistId);
      this.state.unfiled.splice(oldIdx, 1);
    }

    let index = insertIndex;
    if (wasInUnfiled && oldIdx < index) index -= 1;
    index = Math.max(0, Math.min(index, this.state.unfiled.length));
    this.state.unfiled.splice(index, 0, playlistId);
    this.bump();
  }

  removePlaylistFromTree(playlistId: string): void {
    const owner = this.findPlaylistOwner(playlistId);
    if (!owner) return;
    owner.children = owner.children.filter(
      (c) => !(c.type === "playlist" && c.playlistId === playlistId)
    );
    if (!this.state.unfiled.includes(playlistId)) this.state.unfiled.push(playlistId);
    this.bump();
  }
}
