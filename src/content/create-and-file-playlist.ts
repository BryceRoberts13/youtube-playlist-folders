import { TreeStore } from "../store/tree-store";
import type { ExtensionState } from "../types";
import { createUserPlaylist } from "../youtube/create-playlist";
import type { CreatePlaylistResult } from "./create-playlist-modal";

export async function createAndFilePlaylist(
  state: ExtensionState,
  result: CreatePlaylistResult
): Promise<{ next: ExtensionState; playlistId: string }> {
  const playlistId = await createUserPlaylist({
    title: result.title,
    privacy: result.privacy,
    collaborate: result.collaborate,
  });

  const store = new TreeStore(state);
  store.fileNewPlaylist(playlistId, result.folderId, { title: result.title });
  return { next: store.getState(), playlistId };
}
