import { render } from "preact";
import { useEffect } from "preact/hooks";
import type { OverlayMode } from "../shared/messaging";
import { BrowsePane } from "./browse-pane";
import styles from "./styles.css?inline";

interface Props {
  mode: OverlayMode;
  onClose: () => void;
}

function OverlayApp({ mode, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (mode === "browse") return <BrowsePane onClose={onClose} />;

  return (
    <div class="ypf-panel">
      <h2>Search playlists</h2>
      <p>Mode: {mode} — UI wired in Task 8</p>
      <button type="button" onClick={onClose}>
        Close (Esc)
      </button>
    </div>
  );
}

let hostEl: HTMLDivElement | null = null;

export function openOverlay(mode: OverlayMode): void {
  if (hostEl) return;
  hostEl = document.createElement("div");
  hostEl.id = "ypf-overlay-host";
  const shadow = hostEl.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = styles;
  shadow.appendChild(style);
  const backdrop = document.createElement("div");
  backdrop.className = "ypf-backdrop";
  const mount = document.createElement("div");
  backdrop.appendChild(mount);
  shadow.appendChild(backdrop);
  document.body.appendChild(hostEl);

  const close = () => closeOverlay();
  render(<OverlayApp mode={mode} onClose={close} />, mount);
}

export function closeOverlay(): void {
  if (!hostEl) return;
  hostEl.remove();
  hostEl = null;
}
