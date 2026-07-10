import type { ExtensionState } from "../types";
import { migrateUnfiledToRoot } from "./tree-store";

const STORAGE_KEY = "extensionState";
const SYNC_QUOTA_BYTES = 8192;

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

function stateByteSize(state: ExtensionState): number {
  return new TextEncoder().encode(JSON.stringify(state)).length;
}

function stripThumbnails(state: ExtensionState): ExtensionState {
  const meta: ExtensionState["meta"] = {};
  for (const [id, entry] of Object.entries(state.meta)) {
    const { thumbnailUrl: _thumbnailUrl, ...rest } = entry;
    meta[id] = rest;
  }
  return { ...state, meta };
}

function compactForSync(state: ExtensionState): ExtensionState {
  let compact = stripThumbnails(state);

  if (stateByteSize(compact) <= SYNC_QUOTA_BYTES) return compact;

  compact = {
    ...compact,
    meta: Object.fromEntries(
      Object.entries(compact.meta).map(([id, entry]) => [
        id,
        {
          playlistId: entry.playlistId,
          title: entry.title,
          updatedAt: entry.updatedAt,
          missing: entry.missing,
        },
      ])
    ),
  };
  if (stateByteSize(compact) <= SYNC_QUOTA_BYTES) return compact;

  return {
    schemaVersion: state.schemaVersion,
    revision: state.revision,
    root: state.root,
    unfiled: state.unfiled,
    meta: {},
    prefs: state.prefs,
  };
}

function getStorage(): typeof chrome.storage | null {
  if (typeof chrome === "undefined" || !chrome.storage) return null;
  return chrome.storage;
}

async function readStoredState(): Promise<ExtensionState | undefined> {
  const storage = getStorage();
  if (!storage) {
    console.warn("[ypf] chrome.storage unavailable in this context");
    return undefined;
  }

  const [localResult, syncResult] = await Promise.all([
    storage.local.get(STORAGE_KEY),
    storage.sync.get(STORAGE_KEY),
  ]);

  const local = localResult[STORAGE_KEY] as ExtensionState | undefined;
  const sync = syncResult[STORAGE_KEY] as ExtensionState | undefined;

  const validLocal = local?.schemaVersion === 1 ? local : undefined;
  const validSync = sync?.schemaVersion === 1 ? sync : undefined;

  if (validLocal && validSync) {
    return validLocal.revision >= validSync.revision ? validLocal : validSync;
  }
  return validLocal ?? validSync;
}

export async function loadState(): Promise<ExtensionState> {
  const raw = await readStoredState();
  if (!raw) return defaultState();

  const migrated = migrateUnfiledToRoot(raw);
  if (migrated !== raw) {
    await saveState(migrated);
  }
  return migrated;
}

export async function saveState(state: ExtensionState): Promise<void> {
  const storage = getStorage();
  if (!storage) {
    console.warn("[ypf] chrome.storage unavailable, state not saved");
    return;
  }

  await storage.local.set({ [STORAGE_KEY]: state });

  try {
    await storage.sync.set({ [STORAGE_KEY]: compactForSync(state) });
  } catch (err) {
    console.warn("[ypf] chrome.storage.sync unavailable, using local storage only", err);
  }
}

export function onStateChanged(
  callback: (state: ExtensionState) => void
): () => void {
  const storage = getStorage();
  if (!storage) return () => {};

  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    area: string
  ) => {
    if (area !== "sync" && area !== "local") return;
    if (!changes[STORAGE_KEY]) return;
    void readStoredState().then((state) => {
      if (state) callback(state);
    });
  };
  storage.onChanged.addListener(listener);
  return () => storage.onChanged.removeListener(listener);
}
