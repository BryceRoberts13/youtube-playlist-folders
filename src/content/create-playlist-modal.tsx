import { useEffect, useMemo, useState } from "preact/hooks";
import type { FolderNode, NodeId } from "../types";
import type { PlaylistPrivacy } from "../youtube/create-playlist";
import { buildFolderOptions, NONE_FOLDER_ID } from "./folder-options";

export interface CreatePlaylistResult {
  title: string;
  privacy: PlaylistPrivacy;
  collaborate: boolean;
  folderId: NodeId | null;
}

interface Props {
  root: FolderNode;
  busy?: boolean;
  error?: string | null;
  onCancel: () => void;
  onCreate: (result: CreatePlaylistResult) => void;
}

export function CreatePlaylistModal({
  root,
  busy = false,
  error = null,
  onCancel,
  onCreate,
}: Props) {
  const [title, setTitle] = useState("");
  const [privacy, setPrivacy] = useState<PlaylistPrivacy>("private");
  const [folderId, setFolderId] = useState<string>(NONE_FOLDER_ID);
  const [collaborate, setCollaborate] = useState(false);

  const options = useMemo(() => buildFolderOptions(root), [root]);
  const canCreate = title.trim().length > 0 && !busy;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || busy) return;
      e.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [busy, onCancel]);

  return (
    <div
      class="ypf-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        class="ypf-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ypf-create-playlist-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="ypf-create-playlist-title">New playlist</h3>

        <label class="ypf-modal-field">
          <span class="ypf-modal-label">Title</span>
          <input
            class="ypf-modal-input"
            type="text"
            value={title}
            disabled={busy}
            autofocus
            onInput={(e) => setTitle((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canCreate) {
                onCreate({
                  title: title.trim(),
                  privacy,
                  collaborate,
                  folderId: folderId || null,
                });
              }
            }}
          />
        </label>

        <label class="ypf-modal-field">
          <span class="ypf-modal-label">Visibility</span>
          <select
            class="ypf-modal-select"
            value={privacy}
            disabled={busy}
            onChange={(e) =>
              setPrivacy((e.currentTarget as HTMLSelectElement).value as PlaylistPrivacy)
            }
          >
            <option value="private">Private</option>
            <option value="unlisted">Unlisted</option>
            <option value="public">Public</option>
          </select>
        </label>

        <label class="ypf-modal-field">
          <span class="ypf-modal-label">Folder</span>
          <select
            class="ypf-modal-select"
            value={folderId}
            disabled={busy}
            onChange={(e) => setFolderId((e.currentTarget as HTMLSelectElement).value)}
          >
            {options.map((opt) => (
              <option key={opt.id || "__none__"} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label class="ypf-modal-toggle-row">
          <span>Collaborate</span>
          <input
            type="checkbox"
            role="switch"
            checked={collaborate}
            disabled={busy}
            onChange={(e) => setCollaborate((e.currentTarget as HTMLInputElement).checked)}
          />
        </label>

        {error && <p class="ypf-modal-error">{error}</p>}

        <div class="ypf-modal-actions">
          <button type="button" class="ypf-btn" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            class="ypf-btn ypf-btn-primary"
            disabled={!canCreate}
            onClick={() =>
              onCreate({
                title: title.trim(),
                privacy,
                collaborate,
                folderId: folderId || null,
              })
            }
          >
            {busy ? "Creating…" : "Create"}
          </button>
        </div>
      </div>
    </div>
  );
}
