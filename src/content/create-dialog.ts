import { loadState, saveState } from "../store/sync-manager";
import { TreeStore } from "../store/tree-store";
import { fetchUserPlaylists } from "../youtube/innertube-client";
import { buildFolderOptions, NONE_FOLDER_ID } from "./folder-options";
import {
  findCreatedPlaylistId,
  shouldInjectCreateFolderRow,
} from "./create-dialog-helpers";

const ENHANCED_ATTR = "data-ypf-create-enhanced";
const FOLDER_ROW_CLASS = "ypf-create-folder-row";
const STYLE_ID = "ypf-create-dialog-styles";
const PENDING_KEY = "ypf-create-pending";

const DIALOG_SELECTORS = [
  "ytd-add-to-playlist-create-renderer",
  "yt-dialog-view-model",
  "tp-yt-paper-dialog",
  "yt-sheet-view-model",
  "ytd-popup-container tp-yt-paper-dialog",
];

interface PendingCreate {
  title: string;
  folderId: string;
  beforeIds: string[];
  createdAt: number;
}

let observer: MutationObserver | null = null;
let enhanceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingResolveTimer: ReturnType<typeof setTimeout> | null = null;

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .${FOLDER_ROW_CLASS} {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 12px 0;
      padding: 0 24px;
      box-sizing: border-box;
      font-family: "Roboto", "Arial", sans-serif;
    }
    .${FOLDER_ROW_CLASS} label {
      font-size: 12px;
      color: #aaa;
    }
    html[dark="false"] .${FOLDER_ROW_CLASS} label,
    html:not([dark]) .${FOLDER_ROW_CLASS} label {
      color: #606060;
    }
    .${FOLDER_ROW_CLASS} select {
      height: 40px;
      border: 1px solid #3f3f3f;
      border-radius: 8px;
      background: #121212;
      color: #f1f1f1;
      padding: 0 12px;
      font: inherit;
    }
    html[dark="false"] .${FOLDER_ROW_CLASS} select,
    html:not([dark]) .${FOLDER_ROW_CLASS} select {
      background: #fff;
      color: #0f0f0f;
      border-color: #ccc;
    }
  `;
  document.documentElement.appendChild(style);
}

function readDialogHeading(dialog: HTMLElement): string {
  const candidates = dialog.querySelectorAll(
    "h1, h2, h3, #title, yt-formatted-string, .yt-core-attributed-string"
  );
  for (const el of candidates) {
    const text = el.textContent?.trim() ?? "";
    if (/new playlist|create playlist/i.test(text)) return text;
  }
  return dialog.getAttribute("aria-label") ?? "";
}

function findTitleInput(dialog: HTMLElement): HTMLInputElement | null {
  const inputs = dialog.querySelectorAll("input");
  for (const input of inputs) {
    if (!(input instanceof HTMLInputElement)) continue;
    if (input.type === "hidden" || input.type === "checkbox") continue;
    const aria = (input.getAttribute("aria-label") ?? "").toLowerCase();
    const placeholder = (input.getAttribute("placeholder") ?? "").toLowerCase();
    if (aria.includes("title") || placeholder.includes("title") || input.type === "text") {
      return input;
    }
  }
  return dialog.querySelector("textarea") as HTMLInputElement | null;
}

function findVisibilityRow(dialog: HTMLElement): HTMLElement | null {
  const nodes = dialog.querySelectorAll("button, yt-dropdown-menu, tp-yt-paper-dropdown-menu");
  for (const node of nodes) {
    const text = node.textContent?.toLowerCase() ?? "";
    if (text.includes("private") || text.includes("unlisted") || text.includes("public")) {
      return node.closest("div, ytd-dropdown-item-renderer, yt-dropdown-menu") as HTMLElement | null;
    }
  }
  return null;
}

function findCollaborateRow(dialog: HTMLElement): HTMLElement | null {
  const walk = document.createTreeWalker(dialog, NodeFilter.SHOW_ELEMENT);
  let node = walk.currentNode as HTMLElement | null;
  while (node) {
    const text = node.textContent?.trim().toLowerCase() ?? "";
    if (text === "collaborate" || (text.startsWith("collaborate") && text.length < 40)) {
      return node.closest("div, ytd-toggle-item-renderer") as HTMLElement | null;
    }
    node = walk.nextNode() as HTMLElement | null;
  }
  return null;
}

function findCreateButton(dialog: HTMLElement): HTMLElement | null {
  const buttons = dialog.querySelectorAll("button, yt-button-shape button, tp-yt-paper-button");
  for (const button of buttons) {
    const text = button.textContent?.trim().toLowerCase() ?? "";
    if (text === "create") return button as HTMLElement;
  }
  return null;
}

async function buildFolderSelect(rootSelectValue: string): Promise<HTMLSelectElement> {
  const state = await loadState();
  const select = document.createElement("select");
  select.className = "ypf-create-folder-select";
  for (const opt of buildFolderOptions(state.root)) {
    const option = document.createElement("option");
    option.value = opt.id;
    option.textContent = opt.label;
    select.appendChild(option);
  }
  select.value = rootSelectValue || NONE_FOLDER_ID;
  return select;
}

function getPending(): PendingCreate | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingCreate;
  } catch {
    return null;
  }
}

function setPending(pending: PendingCreate | null): void {
  if (!pending) {
    sessionStorage.removeItem(PENDING_KEY);
    return;
  }
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}

async function resolvePendingCreate(): Promise<void> {
  const pending = getPending();
  if (!pending) return;
  if (Date.now() - pending.createdAt > 60_000) {
    setPending(null);
    return;
  }

  try {
    const playlists = await fetchUserPlaylists();
    const playlistId = findCreatedPlaylistId(
      new Set(pending.beforeIds),
      playlists.map((p) => ({ playlistId: p.playlistId, title: p.title })),
      pending.title
    );

    if (!playlistId) return;

    setPending(null);
    if (!pending.folderId) return;

    const state = await loadState();
    const store = new TreeStore(state);
    const metaTitle =
      playlists.find((p) => p.playlistId === playlistId)?.title ?? pending.title;
    store.fileNewPlaylist(playlistId, pending.folderId, { title: metaTitle });
    await saveState(store.getState());
  } catch (err) {
    console.warn("[ypf] failed to file newly created playlist", err);
  }
}

function schedulePendingResolve(): void {
  if (pendingResolveTimer) clearTimeout(pendingResolveTimer);
  pendingResolveTimer = setTimeout(() => {
    void resolvePendingCreate().then(() => {
      // Retry once if still pending (YouTube create can lag).
      if (getPending()) {
        pendingResolveTimer = setTimeout(() => {
          void resolvePendingCreate();
        }, 2500);
      }
    });
  }, 1500);
}

async function enhanceDialog(dialog: HTMLElement): Promise<void> {
  const headingText = readDialogHeading(dialog);
  const titleInput = findTitleInput(dialog);
  if (
    !shouldInjectCreateFolderRow({
      hasTitleField: Boolean(titleInput),
      headingText,
      alreadyEnhanced: dialog.hasAttribute(ENHANCED_ATTR),
    })
  ) {
    return;
  }

  ensureStyles();
  dialog.setAttribute(ENHANCED_ATTR, "1");

  const row = document.createElement("div");
  row.className = FOLDER_ROW_CLASS;
  const label = document.createElement("label");
  label.textContent = "Folder";
  const select = await buildFolderSelect(NONE_FOLDER_ID);
  row.appendChild(label);
  row.appendChild(select);

  const collaborate = findCollaborateRow(dialog);
  const visibility = findVisibilityRow(dialog);
  if (collaborate?.parentElement) {
    collaborate.parentElement.insertBefore(row, collaborate);
  } else if (visibility?.parentElement) {
    visibility.parentElement.insertBefore(row, visibility.nextSibling);
  } else {
    const createBtn = findCreateButton(dialog);
    if (createBtn?.parentElement) {
      createBtn.parentElement.insertBefore(row, createBtn);
    } else {
      dialog.appendChild(row);
    }
  }

  const createBtn = findCreateButton(dialog);
  if (!createBtn || createBtn.dataset.ypfCreateBound === "1") return;
  createBtn.dataset.ypfCreateBound = "1";
  createBtn.addEventListener(
    "click",
    () => {
      const title = titleInput?.value?.trim() ?? "";
      if (!title) return;
      void loadState().then((state) => {
        setPending({
          title,
          folderId: select.value,
          beforeIds: Object.keys(state.meta),
          createdAt: Date.now(),
        });
        schedulePendingResolve();
      });
    },
    true
  );
}

function scanForCreateDialogs(): void {
  for (const selector of DIALOG_SELECTORS) {
    document.querySelectorAll(selector).forEach((node) => {
      if (node instanceof HTMLElement) void enhanceDialog(node);
    });
  }

  // Fallback: any open dialog with New playlist heading.
  document.querySelectorAll('[role="dialog"], dialog').forEach((node) => {
    if (node instanceof HTMLElement) void enhanceDialog(node);
  });
}

function scheduleEnhance(): void {
  if (enhanceTimer) clearTimeout(enhanceTimer);
  enhanceTimer = setTimeout(() => {
    scanForCreateDialogs();
  }, 80);
}

export function mountCreateDialogEnhancer(): void {
  ensureStyles();
  scanForCreateDialogs();
  if (observer) return;
  observer = new MutationObserver(() => scheduleEnhance());
  observer.observe(document.documentElement, { childList: true, subtree: true });
}
