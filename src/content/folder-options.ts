import type { FolderNode, NodeId } from "../types";

/** Sentinel for "None (root)" in create-playlist folder pickers. */
export const NONE_FOLDER_ID = "";

export interface FolderOption {
  id: NodeId;
  label: string;
}

export function buildFolderOptions(root: FolderNode): FolderOption[] {
  const options: FolderOption[] = [{ id: NONE_FOLDER_ID, label: "None (root)" }];

  const walk = (folder: FolderNode, depth: number) => {
    for (const child of folder.children) {
      if (child.type !== "folder") continue;
      const indent = "\u00A0\u00A0".repeat(depth);
      options.push({ id: child.id, label: `${indent}${child.name}` });
      walk(child, depth + 1);
    }
  };

  walk(root, 0);
  return options;
}
