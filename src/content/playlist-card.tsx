import type { PlaylistMeta } from "../types";
import {
  clearDropIndicators,
  insertIndexFromPointer,
  insertSideFromPointer,
  setInsertSideIndicator,
  shouldClearOnDragLeave,
} from "./insert-index-from-pointer";

const FOLDER_DRAG_TYPE = "application/x-ypf-folder-id";

interface Props {
  playlistId: string;
  meta?: PlaylistMeta;
  selected?: boolean;
  draggable?: boolean;
  dropBeforeEnabled?: boolean;
  insertIndex?: number;
  onSelect?: () => void;
  onOpen?: () => void;
  onDropBefore?: (playlistId: string, insertIndex: number) => void;
  onDropFolderBefore?: (folderId: string, insertIndex: number) => void;
}

function formatVideoCount(count: number | undefined): string | undefined {
  if (count === undefined) return undefined;
  return count === 1 ? "1 video" : `${count} videos`;
}

export function PlaylistCard({
  playlistId,
  meta,
  selected = false,
  draggable = true,
  dropBeforeEnabled = false,
  insertIndex,
  onSelect,
  onOpen,
  onDropBefore,
  onDropFolderBefore,
}: Props) {
  const title = meta?.title ?? playlistId;
  const missing = meta?.missing === true;
  const countLabel = formatVideoCount(meta?.videoCount);
  const selectedClass = selected ? " ypf-selected" : "";
  const missingClass = missing ? " ypf-missing" : "";

  return (
    <button
      type="button"
      class={`ypf-playlist-card${selectedClass}${missingClass}`}
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) {
          e.preventDefault();
          return;
        }
        e.dataTransfer?.setData("text/plain", playlistId);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onSelect?.()}
      onDblClick={() => onOpen?.()}
      onDragOver={(e) => {
        if (!dropBeforeEnabled || insertIndex === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        const target = e.currentTarget;
        if (!(target instanceof HTMLElement)) return;
        const side = insertSideFromPointer(e, target.getBoundingClientRect(), "x");
        setInsertSideIndicator(target, side);
      }}
      onDragLeave={(e) => {
        const target = e.currentTarget;
        if (!(target instanceof HTMLElement)) return;
        if (!shouldClearOnDragLeave(target, e.relatedTarget)) return;
        clearDropIndicators(target);
      }}
      onDrop={(e) => {
        if (!dropBeforeEnabled || insertIndex === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        const target = e.currentTarget;
        const nextIndex =
          target instanceof HTMLElement
            ? (() => {
                clearDropIndicators(target);
                return insertIndexFromPointer(
                  insertIndex,
                  e,
                  target.getBoundingClientRect(),
                  "x"
                );
              })()
            : insertIndex;
        const droppedFolderId = e.dataTransfer?.getData(FOLDER_DRAG_TYPE);
        if (droppedFolderId) {
          onDropFolderBefore?.(droppedFolderId, nextIndex);
          return;
        }
        const droppedId = e.dataTransfer?.getData("text/plain");
        if (droppedId) onDropBefore?.(droppedId, nextIndex);
      }}
    >
      <div class="ypf-playlist-card-thumb">
        {meta?.thumbnailUrl ? (
          <img src={meta.thumbnailUrl} alt="" loading="lazy" />
        ) : (
          <div class="ypf-playlist-card-thumb-placeholder" aria-hidden="true" />
        )}
        {countLabel && (
          <div class="ypf-playlist-card-overlay">
            <span class="ypf-playlist-card-icon" aria-hidden="true">
              ▶
            </span>
            <span>{countLabel}</span>
          </div>
        )}
      </div>
      <div class="ypf-playlist-card-details">
        <span class="ypf-playlist-card-title">{title}</span>
        {missing ? (
          <span class="ypf-playlist-card-subtitle ypf-missing-badge">Missing</span>
        ) : (
          <span class="ypf-playlist-card-subtitle">
            {countLabel ?? "View full playlist"}
          </span>
        )}
      </div>
    </button>
  );
}
