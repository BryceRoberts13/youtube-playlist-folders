import type { ExtensionState, FolderNode, NodeId, TreeNode } from "../types";

function uuid(): string {
  return crypto.randomUUID();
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
    const folder: FolderNode = { type: "folder", id: uuid(), name, children: [] };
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
      if (!this.state.unfiled.includes(pid)) this.state.unfiled.push(pid);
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

  movePlaylist(playlistId: string, targetFolderId: NodeId): void {
    const targetFolder = this.findFolder(targetFolderId);
    if (!targetFolder) throw new Error(`Folder ${targetFolderId} not found`);

    const currentOwner = this.findPlaylistOwner(playlistId);
    if (currentOwner?.id === targetFolderId) return;

    if (currentOwner) {
      currentOwner.children = currentOwner.children.filter(
        (c) => !(c.type === "playlist" && c.playlistId === playlistId)
      );
    }
    this.state.unfiled = this.state.unfiled.filter((id) => id !== playlistId);

    const node = { type: "playlist" as const, id: uuid(), playlistId };
    targetFolder.children.push(node);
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
