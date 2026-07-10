import type { PlaylistMeta, SortMode } from "../types";
import { sortUnfiledIds } from "../store/tree-sort";
import { PlaylistCard } from "./playlist-card";

interface Props {
  unfiled: string[];
  meta: Record<string, PlaylistMeta>;
  sortMode: SortMode;
  selectedPlaylistId?: string | null;
  onSelect: (playlistId: string) => void;
  onOpen: (playlistId: string) => void;
  onDropPlaylist?: (playlistId: string, insertIndex: number) => void;
}

function UnfiledInsertZone({
  insertIndex,
  onDropPlaylist,
}: {
  insertIndex: number;
  onDropPlaylist?: (playlistId: string, insertIndex: number) => void;
}) {
  return (
    <div
      class="ypf-insert-zone ypf-insert-zone-unfiled"
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        e.currentTarget.classList.add("ypf-insert-zone-active");
      }}
      onDragLeave={(e) => {
        e.currentTarget.classList.remove("ypf-insert-zone-active");
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.currentTarget.classList.remove("ypf-insert-zone-active");
        const playlistId = e.dataTransfer?.getData("text/plain");
        if (playlistId) onDropPlaylist?.(playlistId, insertIndex);
      }}
    />
  );
}

export function UnfiledSection({
  unfiled,
  meta,
  sortMode,
  selectedPlaylistId,
  onSelect,
  onOpen,
  onDropPlaylist,
}: Props) {
  const sorted = sortUnfiledIds(unfiled, sortMode, meta);
  const allowInsertZones = sortMode === "custom";

  return (
    <section class="ypf-unfiled">
      <h3>Unfiled</h3>
      {sorted.length === 0 && <p>No unfiled playlists.</p>}
      {sorted.length > 0 && (
        <div class="ypf-unfiled-playlists">
          {allowInsertZones && (
            <UnfiledInsertZone insertIndex={0} onDropPlaylist={onDropPlaylist} />
          )}
          <div class="ypf-playlist-grid">
            {sorted.map((playlistId, index) => (
              <PlaylistCard
                key={playlistId}
                playlistId={playlistId}
                meta={meta[playlistId]}
                selected={playlistId === selectedPlaylistId}
                draggable={true}
                dropBeforeEnabled={allowInsertZones}
                insertIndex={index}
                onDropBefore={onDropPlaylist}
                onSelect={() => onSelect(playlistId)}
                onOpen={() => onOpen(playlistId)}
              />
            ))}
          </div>
          {allowInsertZones && (
            <UnfiledInsertZone
              insertIndex={sorted.length}
              onDropPlaylist={onDropPlaylist}
            />
          )}
        </div>
      )}
    </section>
  );
}
