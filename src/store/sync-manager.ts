import type { ExtensionState } from "../types";
import { migrateUnfiledToRoot } from "./tree-store";

const STORAGE_KEY = "extensionState";
/** Marker: 0 = single-item payload under STORAGE_KEY; >0 = JSON string shards. */
const SYNC_CHUNK_COUNT_KEY = "extensionState_chunkCount";
const SYNC_CHUNK_PREFIX = "extensionState_c";

/** Chrome QUOTA_BYTES_PER_ITEM — keep headroom for key length + serialization quirks. */
export const SYNC_QUOTA_BYTES_PER_ITEM = 8192;
const SYNC_ITEM_BUDGET = 7200;

export function defaultState(): ExtensionState {
  return {
    schemaVersion: 1,
    revision: 0,
    root: { type: "folder", id: "root", name: "Playlists", children: [] },
    meta: {},
    prefs: { libraryInjectEnabled: true },
  };
}

/** Chrome measures sync item size as key length + JSON.stringify(value).length. */
export function syncItemSize(key: string, value: unknown): number {
  return key.length + JSON.stringify(value).length;
}

function stripThumbnails(state: ExtensionState): ExtensionState {
  const meta: ExtensionState["meta"] = {};
  for (const [id, entry] of Object.entries(state.meta)) {
    const { thumbnailUrl: _thumbnailUrl, ...rest } = entry;
    meta[id] = rest;
  }
  return { ...state, meta };
}

/** Shrink state for cross-device sync; local storage keeps the full copy. */
export function compactForSync(state: ExtensionState): ExtensionState {
  let compact = stripThumbnails(state);

  if (syncItemSize(STORAGE_KEY, compact) <= SYNC_ITEM_BUDGET) return compact;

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
  if (syncItemSize(STORAGE_KEY, compact) <= SYNC_ITEM_BUDGET) return compact;

  return {
    schemaVersion: state.schemaVersion,
    revision: state.revision,
    root: state.root,
    meta: {},
    prefs: state.prefs,
  };
}

/**
 * Slice `encoded` so each chrome.storage.sync item stays under budget after
 * JSON-encoding the string value (quotes/backslashes expand).
 */
function chunkEncodedState(
  encoded: string
): Record<string, string | number> {
  const items: Record<string, string | number> = {};
  let offset = 0;
  let index = 0;

  while (offset < encoded.length) {
    const key = `${SYNC_CHUNK_PREFIX}${index}`;
    let lo = 1;
    let hi = Math.min(encoded.length - offset, SYNC_ITEM_BUDGET);
    let best = 1;

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const slice = encoded.slice(offset, offset + mid);
      if (syncItemSize(key, slice) <= SYNC_ITEM_BUDGET) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    items[key] = encoded.slice(offset, offset + best);
    offset += best;
    index++;
  }

  items[SYNC_CHUNK_COUNT_KEY] = index;
  return items;
}

/** Split a compact state into sync-safe key/value items (single blob or string chunks). */
export function buildSyncStorageItems(
  state: ExtensionState
): Record<string, ExtensionState | string | number> {
  const compact = compactForSync(state);

  if (syncItemSize(STORAGE_KEY, compact) <= SYNC_ITEM_BUDGET) {
    return {
      [STORAGE_KEY]: compact,
      [SYNC_CHUNK_COUNT_KEY]: 0,
    };
  }

  return chunkEncodedState(JSON.stringify(compact));
}

/** Reassemble state written by buildSyncStorageItems. */
export function parseSyncStorageItems(
  stored: Record<string, unknown>
): ExtensionState | undefined {
  const chunkCountRaw = stored[SYNC_CHUNK_COUNT_KEY];
  const chunkCount =
    typeof chunkCountRaw === "number"
      ? chunkCountRaw
      : typeof chunkCountRaw === "string"
        ? Number(chunkCountRaw)
        : 0;

  if (chunkCount > 0) {
    let encoded = "";
    for (let i = 0; i < chunkCount; i++) {
      const part = stored[`${SYNC_CHUNK_PREFIX}${i}`];
      if (typeof part !== "string") return undefined;
      encoded += part;
    }
    try {
      const parsed = JSON.parse(encoded) as ExtensionState;
      return parsed?.schemaVersion === 1 ? parsed : undefined;
    } catch {
      return undefined;
    }
  }

  const single = stored[STORAGE_KEY] as ExtensionState | undefined;
  return single?.schemaVersion === 1 ? single : undefined;
}

function getStorage(): typeof chrome.storage | null {
  if (typeof chrome === "undefined" || !chrome.storage) return null;
  return chrome.storage;
}

function isSyncKey(key: string): boolean {
  return (
    key === STORAGE_KEY ||
    key === SYNC_CHUNK_COUNT_KEY ||
    key.startsWith(SYNC_CHUNK_PREFIX)
  );
}

async function readStoredState(): Promise<ExtensionState | undefined> {
  const storage = getStorage();
  if (!storage) {
    console.warn("[ypf] chrome.storage unavailable in this context");
    return undefined;
  }

  const [localResult, syncResult] = await Promise.all([
    storage.local.get(STORAGE_KEY),
    storage.sync.get(null),
  ]);

  const local = localResult[STORAGE_KEY] as ExtensionState | undefined;
  const validLocal = local?.schemaVersion === 1 ? local : undefined;
  const validSync = parseSyncStorageItems(syncResult as Record<string, unknown>);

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

async function writeSyncState(
  storage: typeof chrome.storage,
  state: ExtensionState
): Promise<void> {
  const items = buildSyncStorageItems(state);

  for (const [key, value] of Object.entries(items)) {
    if (syncItemSize(key, value) > SYNC_QUOTA_BYTES_PER_ITEM) {
      throw new Error(`sync item too large after chunking: ${key}`);
    }
  }

  const existing = (await storage.sync.get(null)) as Record<string, unknown>;
  const staleKeys = Object.keys(existing).filter(
    (key) => isSyncKey(key) && !(key in items)
  );
  if (staleKeys.length > 0) {
    await storage.sync.remove(staleKeys);
  }
  await storage.sync.set(items);
}

export async function saveState(state: ExtensionState): Promise<void> {
  const storage = getStorage();
  if (!storage) {
    console.warn("[ypf] chrome.storage unavailable, state not saved");
    return;
  }

  await storage.local.set({ [STORAGE_KEY]: state });

  try {
    await writeSyncState(storage, state);
  } catch (err) {
    // Local save already succeeded. Sync can still fail on total 100KB quota;
    // that is a soft limitation, not an extension crash — avoid console.warn
    // so chrome://extensions does not treat it as an error.
    if (typeof console !== "undefined" && typeof console.debug === "function") {
      console.debug("[ypf] chrome.storage.sync skipped, using local only", err);
    }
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
    const touched = Object.keys(changes).some(isSyncKey);
    if (!touched) return;
    void readStoredState().then((state) => {
      if (state) callback(state);
    });
  };
  storage.onChanged.addListener(listener);
  return () => storage.onChanged.removeListener(listener);
}
