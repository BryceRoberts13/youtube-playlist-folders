import type { ExtensionState } from "../types";

const STORAGE_KEY = "extensionState";

export function defaultState(): ExtensionState {
  return {
    schemaVersion: 1,
    revision: 0,
    root: { type: "folder", id: "root", name: "Playlists", children: [] },
    unfiled: [],
    meta: {},
    prefs: { libraryInjectEnabled: true },
  };
}

export async function loadState(): Promise<ExtensionState> {
  const result = await chrome.storage.sync.get(STORAGE_KEY);
  const raw = result[STORAGE_KEY] as ExtensionState | undefined;
  if (!raw || raw.schemaVersion !== 1) return defaultState();
  return raw;
}

export async function saveState(state: ExtensionState): Promise<void> {
  try {
    await chrome.storage.sync.set({ [STORAGE_KEY]: state });
  } catch (err) {
    console.warn("sync quota exceeded, falling back to local", err);
    await chrome.storage.local.set({ [STORAGE_KEY]: state });
  }
}

export function onStateChanged(
  callback: (state: ExtensionState) => void
): () => void {
  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    area: string
  ) => {
    if (area !== "sync" && area !== "local") return;
    const change = changes[STORAGE_KEY];
    if (change?.newValue) callback(change.newValue as ExtensionState);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
