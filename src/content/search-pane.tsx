import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { loadState } from "../store/sync-manager";
import {
  buildSearchIndex,
  searchPlaylists,
  type SearchEntry,
} from "../search/search-index";
import type { ExtensionState } from "../types";

interface Props {
  onClose?: () => void;
}

function playlistUrl(playlistId: string): string {
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

export function SearchPane({ onClose }: Props) {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    loadState().then((next) => {
      if (mounted) setState(next);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
  }, [state]);

  const index = useMemo(
    () => (state ? buildSearchIndex(state) : []),
    [state]
  );

  const results = useMemo(
    () => searchPlaylists(index, query),
    [index, query]
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, results.length]);

  const openResult = (entry: SearchEntry) => {
    window.location.href = playlistUrl(entry.playlistId);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (results.length === 0) return;

    if (e.key === "ArrowDown" || e.key === "j") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp" || e.key === "k") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const entry = results[selectedIndex];
      if (entry) openResult(entry);
    }
  };

  if (!state) return <div class="ypf-panel">Loading…</div>;

  return (
    <div class="ypf-panel ypf-search-pane">
      <div class="ypf-toolbar">
        <h2>Search playlists</h2>
        {onClose && (
          <button type="button" class="ypf-btn" onClick={onClose}>
            Close (Esc)
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="search"
        class="ypf-search-input"
        placeholder="Type to filter…"
        value={query}
        onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        spellcheck={false}
      />

      <ul class="ypf-search-results" role="listbox">
        {results.length === 0 && (
          <li class="ypf-search-empty">No matching playlists.</li>
        )}
        {results.map((entry, i) => (
          <li key={entry.playlistId} role="option" aria-selected={i === selectedIndex}>
            <button
              type="button"
              class={`ypf-search-result${i === selectedIndex ? " ypf-selected" : ""}`}
              onClick={() => openResult(entry)}
              onMouseEnter={() => setSelectedIndex(i)}
            >
              <span class="ypf-search-result-title">{entry.title}</span>
              <span class="ypf-search-breadcrumb">{entry.breadcrumb}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
