import { loadState, onStateChanged } from "../store/sync-manager";
import type { ExtensionState, PlaylistMeta } from "../types";
import {
  buildRecentPlaylistRanks,
  buildSaveDialogOrder,
  buildTitleToPlaylistIdMap,
  filterSaveDialogOrder,
  hasFolderStructure,
  resolvePlaylistMeta,
  normalizePlaylistIdForMeta,
  type AddablePlaylistKeys,
  type RecentPlaylistRanks,
  type SaveDialogSegment,
} from "./save-dialog-order";

const ENHANCED_ATTR = "data-ypf-save-enhanced";
const FOLDER_HEADER_CLASS = "ypf-save-folder-header";
const FOLDER_ROW_CLASS = "ypf-save-folder-row";
const FALLBACK_ROW_CLASS = "ypf-save-fallback-row";
const HIDDEN_CLASS = "ypf-save-section-hidden";
const STYLE_ID = "ypf-save-dialog-styles";
const PARENT_FOLDERS_ATTR = "data-ypf-parent-folders";

const MENU_SELECTORS = [
  "yt-contextual-sheet-layout",
  "ytd-save-to-playlist-dialog-renderer",
  "ytd-add-to-playlist-renderer",
  "tp-yt-iron-dropdown",
];

const LIST_SELECTORS = {
  modern: "yt-list-view-model.ytListViewModelHost, .ytListViewModelHost",
  legacy: "#playlists",
} as const;

const ROW_SELECTORS = {
  modern: "toggleable-list-item-view-model",
  legacy: "ytd-playlist-add-to-option-renderer",
} as const;

const NON_PLAYLIST_ROW_SELECTORS = {
  modern: "yt-list-item-view-model:not(toggleable-list-item-view-model)",
  legacy: "",
} as const;

const TITLE_SELECTORS = {
  modern: ".ytListItemViewModelTitle, .ytAttributedStringHost, .yt-core-attributed-string",
  legacy: "#label, yt-formatted-string[title]",
} as const;

interface SaveDialogList {
  list: HTMLElement;
  isLegacy: boolean;
}

let latestState: ExtensionState | null = null;
let stateReady: Promise<void> | null = null;
let observer: MutationObserver | null = null;
let enhanceTimer: ReturnType<typeof setTimeout> | null = null;
let isEnhancing = false;
let documentClickBound = false;
const collapsedFolderIds = new Set<string>();
const enhancedLists = new WeakMap<
  HTMLElement,
  { rowCount: number; revision: number; playlistCount: number }
>();

const BOOKMARK_FILLED_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18 3H6a1 1 0 0 0-1 1v16l7-4 7 4V4a1 1 0 0 0-1-1z"/></svg>`;
const BOOKMARK_OUTLINE_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" d="M18 3H6a1 1 0 0 0-1 1v16l7-4 7 4V4a1 1 0 0 0-1-1z"/></svg>`;

function isNativePlaylistRow(node: Node, isLegacy: boolean): boolean {
  if (!(node instanceof Element)) return false;
  const selector = isLegacy ? ROW_SELECTORS.legacy : ROW_SELECTORS.modern;
  return node.matches(selector) || node.querySelector(selector) !== null;
}

function bindDocumentInteractions(): void {
  if (documentClickBound) return;
  documentClickBound = true;

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const header = target.closest(`.${FOLDER_HEADER_CLASS}`);
      if (!(header instanceof HTMLElement)) return;
      if (!header.closest(`[${ENHANCED_ATTR}]`)) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      toggleFolderHeader(header);
    },
    true
  );
}

function setSectionVisible(el: HTMLElement, visible: boolean): void {
  el.classList.toggle(HIDDEN_CLASS, !visible);
  if (visible) {
    el.removeAttribute("hidden");
    el.style.removeProperty("display");
  } else {
    el.setAttribute("hidden", "");
  }
}

export function isSaveDialogSectionVisible(
  parentFolderIds: readonly string[],
  collapsed: ReadonlySet<string>
): boolean {
  return parentFolderIds.every((id) => !collapsed.has(id));
}

function readParentFolderIds(el: Element): string[] {
  const raw = el.getAttribute(PARENT_FOLDERS_ATTR);
  if (!raw) return [];
  return raw.split(",").filter(Boolean);
}

function setParentFolderIds(el: HTMLElement, folderIds: readonly string[]): void {
  if (folderIds.length === 0) el.removeAttribute(PARENT_FOLDERS_ATTR);
  else el.setAttribute(PARENT_FOLDERS_ATTR, folderIds.join(","));
}

function readCollapsedFromList(list: HTMLElement): Set<string> {
  const collapsed = new Set<string>();
  for (const header of list.querySelectorAll(`.${FOLDER_HEADER_CLASS}`)) {
    if (!(header instanceof HTMLElement)) continue;
    const folderId = header.dataset.ypfFolderId;
    if (!folderId) continue;
    if (header.classList.contains("ypf-save-folder-header-collapsed")) {
      collapsed.add(folderId);
    }
  }
  return collapsed;
}

function applyFolderVisibility(list: HTMLElement): void {
  for (const el of list.querySelectorAll(
    `.${FOLDER_HEADER_CLASS}, .${FOLDER_ROW_CLASS}, .${FALLBACK_ROW_CLASS}`
  )) {
    if (!(el instanceof HTMLElement)) continue;
    const parentFolderIds = readParentFolderIds(el);
    const visible = isSaveDialogSectionVisible(parentFolderIds, collapsedFolderIds);
    setSectionVisible(el, visible);
  }
}

function toggleFolderHeader(header: HTMLElement): void {
  const folderId = header.dataset.ypfFolderId;
  if (!folderId) return;

  const willCollapse = !header.classList.contains("ypf-save-folder-header-collapsed");
  if (willCollapse) collapsedFolderIds.add(folderId);
  else collapsedFolderIds.delete(folderId);

  header.classList.toggle("ypf-save-folder-header-collapsed", willCollapse);
  header.setAttribute("aria-expanded", willCollapse ? "false" : "true");

  const chevron = header.querySelector(".ypf-save-folder-chevron");
  if (chevron) chevron.textContent = willCollapse ? "▸" : "▾";

  const list = header.closest(`[${ENHANCED_ATTR}]`);
  if (list instanceof HTMLElement) applyFolderVisibility(list);
}

function normalizePlaylistId(id: string): string {
  return normalizePlaylistIdForMeta(id);
}

function normalizePlaylistRow(row: HTMLElement, isLegacy: boolean): HTMLElement {
  if (isLegacy) return row;
  const outer = row.closest("toggleable-list-item-view-model, yt-list-item-view-model");
  return outer instanceof HTMLElement ? outer : row;
}

function querySelectorDeep(root: Element, selector: string): Element | null {
  const direct = root.querySelector(selector);
  if (direct) return direct;

  for (const el of root.querySelectorAll("*")) {
    const shadow = el.shadowRoot;
    if (!shadow) continue;
    const found = shadow.querySelector(selector);
    if (found) return found;
  }

  return null;
}

function ensureListFlexLayout(list: HTMLElement): void {
  list.style.display = "flex";
  list.style.flexDirection = "column";
  list.style.maxHeight = "min(70vh, 640px)";
  list.style.overflowY = "auto";
}

function ensureDialogSize(menu: HTMLElement): void {
  const targets = [
    menu,
    menu.querySelector("yt-sheet-view-model"),
    menu.querySelector("yt-contextual-sheet-layout"),
    menu.closest("yt-contextual-sheet-layout"),
    menu.closest("tp-yt-iron-dropdown"),
  ];

  for (const target of targets) {
    if (!(target instanceof HTMLElement)) continue;
    target.style.minWidth = "420px";
    target.style.maxWidth = "480px";
    target.style.maxHeight = "min(85vh, 760px)";
  }
}

function hideNonPlaylistRows(list: HTMLElement, isLegacy: boolean): void {
  if (isLegacy) return;

  for (const row of list.querySelectorAll(NON_PLAYLIST_ROW_SELECTORS.modern)) {
    if (!(row instanceof HTMLElement)) continue;
    row.style.display = "none";
    row.setAttribute("hidden", "");
  }
}

function setPlaylistRowIndent(
  row: HTMLElement,
  parentFolderIds: readonly string[],
  isLegacy: boolean
): void {
  const depth = parentFolderIds.length;
  if (depth === 0) return;

  const indent = `${20 + depth * 16}px`;
  row.style.paddingLeft = indent;

  if (!isLegacy) {
    const host = querySelectorDeep(row, ".toggleableListItemViewModelHost");
    if (host instanceof HTMLElement) {
      host.style.paddingLeft = indent;
    }
  }
}

function clearRowOrder(row: HTMLElement): void {
  row.classList.remove(FOLDER_ROW_CLASS);
  row.style.removeProperty("order");
  row.style.removeProperty("padding-left");
  row.removeAttribute(PARENT_FOLDERS_ATTR);
  setSectionVisible(row, true);

  const host = querySelectorDeep(row, ".toggleableListItemViewModelHost");
  if (host instanceof HTMLElement) {
    host.style.removeProperty("padding-left");
  }
}

function ensureStyles(): void {
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = `
    .${HIDDEN_CLASS} {
      display: none !important;
    }
    .${FOLDER_HEADER_CLASS} {
      display: flex;
      align-items: center;
      gap: 12px;
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      margin: 0;
      padding: 12px 20px;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: rgba(255, 255, 255, 0.9);
      font: 500 14px/1.4 "Roboto", "Arial", sans-serif;
      text-align: left;
      cursor: pointer;
      user-select: none;
      pointer-events: auto;
      position: relative;
      z-index: 2;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      order: 0;
    }
    [${ENHANCED_ATTR}] {
      display: flex !important;
      flex-direction: column !important;
    }
    .${FOLDER_ROW_CLASS} {
      width: 100%;
      flex-shrink: 0;
      box-sizing: border-box;
    }
    toggleable-list-item-view-model.${FOLDER_ROW_CLASS} {
      display: block;
      width: 100%;
    }
    .${FOLDER_HEADER_CLASS}:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .${FOLDER_HEADER_CLASS}:active {
      background: rgba(255, 255, 255, 0.12);
    }
    .${FOLDER_HEADER_CLASS}:focus-visible {
      outline: 2px solid #3ea6ff;
      outline-offset: -2px;
    }
    .ypf-save-folder-chevron {
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      font-size: 14px;
      line-height: 1;
      color: rgba(255, 255, 255, 0.7);
    }
    .ypf-save-folder-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    html[dark="false"] .${FOLDER_HEADER_CLASS},
    html:not([dark]) .${FOLDER_HEADER_CLASS} {
      color: rgba(15, 15, 15, 0.9);
    }
    html[dark="false"] .${FOLDER_HEADER_CLASS}:hover,
    html:not([dark]) .${FOLDER_HEADER_CLASS}:hover {
      background: rgba(0, 0, 0, 0.06);
    }
    html[dark="false"] .${FOLDER_HEADER_CLASS}:active,
    html:not([dark]) .${FOLDER_HEADER_CLASS}:active {
      background: rgba(0, 0, 0, 0.1);
    }
    html[dark="false"] .ypf-save-folder-chevron,
    html:not([dark]) .ypf-save-folder-chevron {
      color: rgba(15, 15, 15, 0.6);
    }
    .${FALLBACK_ROW_CLASS} {
      display: flex;
      align-items: center;
      gap: 16px;
      box-sizing: border-box;
      width: 100%;
      min-height: 64px;
      margin: 0;
      padding: 8px 24px 8px 20px;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: rgba(255, 255, 255, 0.9);
      font: 400 14px/1.4 "Roboto", "Arial", sans-serif;
      text-align: left;
      cursor: pointer;
    }
    .${FALLBACK_ROW_CLASS}:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .ypf-save-card-thumb {
      flex-shrink: 0;
      width: 40px;
      height: 40px;
      border-radius: 2px;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.1);
    }
    .ypf-save-card-thumb img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .ypf-save-card-thumb-empty {
      width: 100%;
      height: 100%;
      background: linear-gradient(135deg, #3a3a3a, #2a2a2a);
    }
    .ypf-save-card-details {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .ypf-save-card-title {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 14px;
      font-weight: 400;
      line-height: 1.4;
    }
    .ypf-save-card-subtitle {
      font-size: 12px;
      line-height: 1.3;
      color: rgba(255, 255, 255, 0.6);
    }
    .ypf-save-card-bookmark {
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      color: rgba(255, 255, 255, 0.55);
    }
    .ypf-save-card-bookmark-selected {
      color: rgba(255, 255, 255, 0.9);
    }
    .ypf-save-card-bookmark svg {
      display: block;
      width: 24px;
      height: 24px;
    }
    html[dark="false"] .${FALLBACK_ROW_CLASS},
    html:not([dark]) .${FALLBACK_ROW_CLASS} {
      color: rgba(15, 15, 15, 0.9);
    }
    html[dark="false"] .${FALLBACK_ROW_CLASS}:hover,
    html:not([dark]) .${FALLBACK_ROW_CLASS}:hover {
      background: rgba(0, 0, 0, 0.06);
    }
    html[dark="false"] .ypf-save-card-subtitle,
    html:not([dark]) .ypf-save-card-subtitle {
      color: rgba(15, 15, 15, 0.6);
    }
    html[dark="false"] .ypf-save-card-bookmark,
    html:not([dark]) .ypf-save-card-bookmark {
      color: rgba(15, 15, 15, 0.55);
    }
    html[dark="false"] .ypf-save-card-bookmark-selected,
    html:not([dark]) .ypf-save-card-bookmark-selected {
      color: rgba(15, 15, 15, 0.9);
    }
  `;
}

function collectAddablePlaylistKeys(
  rows: HTMLElement[],
  isLegacy: boolean,
  titleToId: Map<string, string>
): AddablePlaylistKeys {
  const ids = new Set<string>();
  const titles = new Set<string>();

  for (const row of rows) {
    const playlistId = extractPlaylistId(row, isLegacy, titleToId);
    if (playlistId) ids.add(normalizePlaylistId(playlistId));

    const title = extractRowTitle(row, isLegacy).trim().toLowerCase();
    if (title) titles.add(title);
  }

  return { ids, titles };
}

/** YouTube lists save-dialog rows as most recently added to first. */
function collectNativePlaylistOrder(
  rows: HTMLElement[],
  isLegacy: boolean,
  titleToId: Map<string, string>
): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const playlistId = extractPlaylistId(row, isLegacy, titleToId);
    if (!playlistId) continue;
    const normalized = normalizePlaylistId(playlistId);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    ordered.push(normalized);
  }
  return ordered;
}

function buildFilteredSaveDialogOrder(
  root: ExtensionState["root"],
  sortMode: ExtensionState["prefs"]["sortMode"],
  meta: Record<string, PlaylistMeta>,
  addable: AddablePlaylistKeys,
  recentRanks?: RecentPlaylistRanks
): SaveDialogSegment[] {
  const order = buildSaveDialogOrder(root, sortMode ?? "custom", meta, recentRanks);
  return filterSaveDialogOrder(order, addable, meta);
}

function takeUnmatchedRow(
  playlistId: string,
  meta: Record<string, PlaylistMeta>,
  unmatched: HTMLElement[],
  isLegacy: boolean,
  titleToId: Map<string, string>
): HTMLElement | undefined {
  const normalizedId = normalizePlaylistId(playlistId);

  for (let i = 0; i < unmatched.length; i++) {
    const row = unmatched[i];
    const rowId = extractPlaylistId(row, isLegacy, titleToId);
    if (rowId && normalizePlaylistId(rowId) === normalizedId) {
      return unmatched.splice(i, 1)[0];
    }
  }

  const title = resolvePlaylistMeta(meta, playlistId).title.trim().toLowerCase();
  if (!title) return undefined;

  for (let i = 0; i < unmatched.length; i++) {
    if (extractRowTitle(unmatched[i], isLegacy).toLowerCase() === title) {
      return unmatched.splice(i, 1)[0];
    }
  }

  return undefined;
}

async function ensureState(): Promise<ExtensionState | null> {
  if (latestState) return latestState;
  if (!stateReady) {
    stateReady = loadState().then((state) => {
      latestState = state;
    });
  }
  await stateReady;
  return latestState;
}

function findSaveDialogList(menu: Element): SaveDialogList | null {
  const legacyList = menu.querySelector(LIST_SELECTORS.legacy);
  if (legacyList instanceof HTMLElement) {
    return { list: legacyList, isLegacy: true };
  }

  const modernList = menu.querySelector(LIST_SELECTORS.modern);
  if (modernList instanceof HTMLElement) {
    return { list: modernList, isLegacy: false };
  }

  return null;
}

function isVisibleMenu(menu: HTMLElement): boolean {
  if (menu.closest("[aria-hidden='true']")) return false;
  const style = getComputedStyle(menu);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return false;
  }
  const rect = menu.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findOpenSaveDialog(): SaveDialogList | null {
  for (const selector of MENU_SELECTORS) {
    const menus = document.querySelectorAll(selector);
    for (const menu of menus) {
      if (!(menu instanceof HTMLElement)) continue;
      if (!isVisibleMenu(menu)) continue;
      const context = findSaveDialogList(menu);
      if (context) return context;
    }
  }

  const popup = document.querySelector("ytd-popup-container");
  if (popup instanceof HTMLElement) {
    for (const menu of popup.querySelectorAll("tp-yt-iron-dropdown")) {
      if (!(menu instanceof HTMLElement)) continue;
      if (!isVisibleMenu(menu)) continue;
      const context = findSaveDialogList(menu);
      if (context) return context;
    }
  }

  return null;
}

function extractRowTitle(row: Element, isLegacy: boolean): string {
  if (!isLegacy) {
    const modernSelectors = [
      ".ytListItemViewModelTitle",
      ".ytAttributedStringHost",
      ".yt-core-attributed-string",
      "[class*='title']",
    ];
    for (const selector of modernSelectors) {
      const el = querySelectorDeep(row, selector);
      if (!el) continue;
      const title =
        el.getAttribute("title")?.trim() ??
        el.textContent?.trim() ??
        "";
      if (title) return title;
    }

    const ariaLabel = row.getAttribute("aria-label")?.trim();
    if (ariaLabel) return ariaLabel;
  }

  const selector = isLegacy ? TITLE_SELECTORS.legacy : TITLE_SELECTORS.modern;
  const titleEl = isLegacy ? row.querySelector(selector) : querySelectorDeep(row, selector);
  if (!titleEl) return "";
  return (
    titleEl.getAttribute("title")?.trim() ??
    titleEl.textContent?.trim() ??
    ""
  );
}

function extractPlaylistId(
  row: Element,
  isLegacy: boolean,
  titleToId: Map<string, string>
): string | null {
  const rowWithData = row as HTMLElement & { playlistId?: string; data?: { playlistId?: string } };
  if (typeof rowWithData.playlistId === "string") {
    return normalizePlaylistId(rowWithData.playlistId);
  }
  if (typeof rowWithData.data?.playlistId === "string") {
    return normalizePlaylistId(rowWithData.data.playlistId);
  }

  for (const attr of ["data-playlist-id", "data-list-id", "playlist-id"]) {
    const value = row.getAttribute(attr);
    if (value) return normalizePlaylistId(value);
  }

  const title = extractRowTitle(row, isLegacy).toLowerCase();
  if (title && titleToId.has(title)) {
    return titleToId.get(title) ?? null;
  }

  const link = querySelectorDeep(row, 'a[href*="list="]');
  if (link instanceof HTMLAnchorElement) {
    const match = link.href.match(/[?&]list=([^&]+)/);
    if (match?.[1]) return normalizePlaylistId(match[1]);
  }

  return null;
}

function queryRows(list: HTMLElement, isLegacy: boolean): HTMLElement[] {
  const selector = isLegacy ? ROW_SELECTORS.legacy : ROW_SELECTORS.modern;
  const seen = new Set<HTMLElement>();
  const rows: HTMLElement[] = [];

  for (const node of list.querySelectorAll(selector)) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.classList.contains(FOLDER_HEADER_CLASS)) continue;
    if (node.classList.contains(FALLBACK_ROW_CLASS)) continue;
    const row = normalizePlaylistRow(node, isLegacy);
    if (seen.has(row)) continue;
    seen.add(row);
    rows.push(row);
  }

  return rows;
}

function removeFolderHeaders(list: HTMLElement): void {
  list
    .querySelectorAll(`.${FOLDER_HEADER_CLASS}, .${FALLBACK_ROW_CLASS}`)
    .forEach((node) => node.remove());
  list.removeAttribute(ENHANCED_ATTR);
}

function findNativeRowClickTarget(row: HTMLElement): HTMLElement {
  const target = querySelectorDeep(
    row,
    'button, [role="checkbox"], tp-yt-paper-checkbox, yt-checkbox-view-model, .toggleableListItemViewModelHost'
  );
  return target instanceof HTMLElement ? target : row;
}

export function isNativeRowSelected(row: HTMLElement, isLegacy: boolean): boolean {
  const candidates = [
    row,
    querySelectorDeep(row, ".toggleableListItemViewModelHost"),
    querySelectorDeep(row, '[role="checkbox"]'),
    querySelectorDeep(row, "yt-checkbox-view-model"),
    querySelectorDeep(row, "tp-yt-paper-checkbox"),
  ];

  for (const candidate of candidates) {
    if (!(candidate instanceof HTMLElement)) continue;
    const ariaChecked = candidate.getAttribute("aria-checked");
    if (ariaChecked === "true") return true;
    if (ariaChecked === "false") return false;
    if (candidate.getAttribute("aria-pressed") === "true") return true;
    if (candidate.classList.contains("checked") || candidate.classList.contains("selected")) {
      return true;
    }
  }

  return false;
}

function setFallbackBookmarkSelected(bookmark: HTMLElement, selected: boolean): void {
  bookmark.classList.toggle("ypf-save-card-bookmark-selected", selected);
  bookmark.innerHTML = selected ? BOOKMARK_FILLED_SVG : BOOKMARK_OUTLINE_SVG;
}

function findNativeRowForPlaylist(
  list: HTMLElement,
  playlistId: string,
  meta: Record<string, PlaylistMeta>,
  isLegacy: boolean,
  titleToId: Map<string, string>
): HTMLElement | null {
  const normalizedId = normalizePlaylistId(playlistId);
  const title = resolvePlaylistMeta(meta, playlistId).title.trim().toLowerCase();

  for (const row of queryRows(list, isLegacy)) {
    if (row.classList.contains(FALLBACK_ROW_CLASS)) continue;
    const rowId = extractPlaylistId(row, isLegacy, titleToId);
    const rowTitle = extractRowTitle(row, isLegacy).toLowerCase();
    if (
      (rowId && normalizePlaylistId(rowId) === normalizedId) ||
      (title && rowTitle === title)
    ) {
      return row;
    }
  }

  return null;
}

function activateNativePlaylistRow(
  list: HTMLElement,
  playlistId: string,
  meta: Record<string, PlaylistMeta>,
  isLegacy: boolean,
  titleToId: Map<string, string>,
  nativeRow?: HTMLElement | null
): HTMLElement | null {
  const row =
    nativeRow ?? findNativeRowForPlaylist(list, playlistId, meta, isLegacy, titleToId);
  if (!row) return null;

  const wasHidden = row.classList.contains(HIDDEN_CLASS);
  if (wasHidden) {
    row.classList.remove(HIDDEN_CLASS);
    row.removeAttribute("hidden");
    row.style.removeProperty("display");
  }

  findNativeRowClickTarget(row).click();

  if (wasHidden) {
    setSectionVisible(row, false);
  }

  return row;
}

function createFallbackPlaylistRow(
  playlistId: string,
  meta: Record<string, PlaylistMeta>,
  parentFolderIds: readonly string[],
  orderIndex: number,
  list: HTMLElement,
  isLegacy: boolean,
  titleToId: Map<string, string>,
  nativeRow: HTMLElement | null
): HTMLElement {
  const entry = resolvePlaylistMeta(meta, playlistId);
  const row = document.createElement("button");
  row.type = "button";
  row.className = `${FOLDER_ROW_CLASS} ${FALLBACK_ROW_CLASS}`;
  row.dataset.ypfPlaylistId = playlistId;
  row.style.order = String(orderIndex);
  setParentFolderIds(row, parentFolderIds);
  setPlaylistRowIndent(row, parentFolderIds, isLegacy);

  const thumb = document.createElement("div");
  thumb.className = "ypf-save-card-thumb";
  if (entry?.thumbnailUrl) {
    const img = document.createElement("img");
    img.src = entry.thumbnailUrl;
    img.alt = "";
    img.loading = "lazy";
    thumb.appendChild(img);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "ypf-save-card-thumb-empty";
    thumb.appendChild(placeholder);
  }

  const details = document.createElement("div");
  details.className = "ypf-save-card-details";

  const title = document.createElement("span");
  title.className = "ypf-save-card-title";
  title.textContent = entry.title;

  const subtitle = document.createElement("span");
  subtitle.className = "ypf-save-card-subtitle";
  subtitle.textContent = entry.missing ? "Missing" : "Private";

  details.appendChild(title);
  details.appendChild(subtitle);

  const bookmark = document.createElement("span");
  bookmark.className = "ypf-save-card-bookmark";
  bookmark.setAttribute("aria-hidden", "true");
  setFallbackBookmarkSelected(
    bookmark,
    nativeRow ? isNativeRowSelected(nativeRow, isLegacy) : false
  );

  row.appendChild(thumb);
  row.appendChild(details);
  row.appendChild(bookmark);

  row.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const linkedNative =
      nativeRow ?? findNativeRowForPlaylist(list, playlistId, meta, isLegacy, titleToId);
    const clickedNative = activateNativePlaylistRow(
      list,
      playlistId,
      meta,
      isLegacy,
      titleToId,
      linkedNative
    );
    if (!clickedNative) return;
    queueMicrotask(() => {
      setFallbackBookmarkSelected(bookmark, isNativeRowSelected(clickedNative, isLegacy));
    });
  });

  return row;
}

function createFolderHeader(
  segment: Extract<SaveDialogSegment, { type: "folder-header" }>,
  collapsed: boolean
): HTMLElement {
  const header = document.createElement("button");
  header.type = "button";
  header.className = `${FOLDER_HEADER_CLASS}${collapsed ? " ypf-save-folder-header-collapsed" : ""}`;
  header.dataset.ypfFolderId = segment.folderId;
  header.style.paddingLeft = `${20 + segment.depth * 16}px`;
  header.setAttribute("aria-expanded", collapsed ? "false" : "true");
  setParentFolderIds(header, segment.parentFolderIds);

  const chevron = document.createElement("span");
  chevron.className = "ypf-save-folder-chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = collapsed ? "▸" : "▾";

  const name = document.createElement("span");
  name.className = "ypf-save-folder-name";
  name.textContent = segment.name;

  header.appendChild(chevron);
  header.appendChild(name);
  return header;
}

function needsEnhancement(
  list: HTMLElement,
  isLegacy: boolean,
  state: ExtensionState
): boolean {
  const rows = queryRows(list, isLegacy);
  const sortMode = state.prefs.sortMode ?? "custom";
  const titleToId = buildTitleToPlaylistIdMap(state.meta);
  const addable = collectAddablePlaylistKeys(rows, isLegacy, titleToId);
  const recentRanks = buildRecentPlaylistRanks(
    collectNativePlaylistOrder(rows, isLegacy, titleToId)
  );
  const order = buildFilteredSaveDialogOrder(
    state.root,
    sortMode,
    state.meta,
    addable,
    recentRanks
  );
  const playlistCount = order.filter((segment) => segment.type === "playlist").length;

  if (list.hasAttribute(ENHANCED_ATTR) && rows.length === 0) return true;
  if (rows.length === 0) return false;

  if (!list.hasAttribute(ENHANCED_ATTR)) return true;
  if (list.querySelectorAll(`.${FOLDER_HEADER_CLASS}`).length === 0 && playlistCount > 0) {
    return true;
  }

  const snapshot = enhancedLists.get(list);
  if (!snapshot) return true;
  if (snapshot.rowCount !== rows.length) return true;
  if (snapshot.playlistCount !== playlistCount) return true;
  if (snapshot.revision !== state.revision) return true;
  return false;
}

function enhanceSaveDialogList(context: SaveDialogList, state: ExtensionState): void {
  const { list, isLegacy } = context;
  if (!hasFolderStructure(state.root)) return;
  if (!needsEnhancement(list, isLegacy, state)) return;

  const rows = queryRows(list, isLegacy);
  if (rows.length === 0) return;

  const sortMode = state.prefs.sortMode ?? "custom";
  const titleToId = buildTitleToPlaylistIdMap(state.meta);
  const addable = collectAddablePlaylistKeys(rows, isLegacy, titleToId);
  const recentRanks = buildRecentPlaylistRanks(
    collectNativePlaylistOrder(rows, isLegacy, titleToId)
  );
  const order = buildFilteredSaveDialogOrder(
    state.root,
    sortMode,
    state.meta,
    addable,
    recentRanks
  );
  if (order.length === 0) {
    if (list.hasAttribute(ENHANCED_ATTR)) {
      removeFolderHeaders(list);
      enhancedLists.delete(list);
    }
    return;
  }

  isEnhancing = true;
  try {
    const rowById = new Map<string, HTMLElement>();
    const unmatched: HTMLElement[] = [];

    for (const row of rows) {
      clearRowOrder(row);
      const playlistId = extractPlaylistId(row, isLegacy, titleToId);
      if (playlistId) {
        const normalizedId = normalizePlaylistId(playlistId);
        if (!rowById.has(normalizedId)) {
          rowById.set(normalizedId, row);
        } else {
          unmatched.push(row);
        }
      } else {
        unmatched.push(row);
      }
    }

    const preservedCollapsed = list.hasAttribute(ENHANCED_ATTR)
      ? readCollapsedFromList(list)
      : null;

    removeFolderHeaders(list);
    collapsedFolderIds.clear();
    ensureListFlexLayout(list);

    const placed = new Set<string>();
    const consumedNative = new Set<HTMLElement>();
    let orderIndex = 0;

    for (const segment of order) {
      if (segment.type === "folder-header") {
        const collapsed = preservedCollapsed?.has(segment.folderId) ?? false;
        if (collapsed) collapsedFolderIds.add(segment.folderId);

        const header = createFolderHeader(segment, collapsed);
        header.style.order = String(orderIndex++);
        list.appendChild(header);
        continue;
      }

      const normalizedSegmentId = normalizePlaylistId(segment.playlistId);
      const nativeRow =
        rowById.get(normalizedSegmentId) ??
        takeUnmatchedRow(segment.playlistId, state.meta, unmatched, isLegacy, titleToId) ??
        null;

      if (nativeRow) consumedNative.add(nativeRow);

      const fallback = createFallbackPlaylistRow(
        segment.playlistId,
        state.meta,
        segment.parentFolderIds,
        orderIndex++,
        list,
        isLegacy,
        titleToId,
        nativeRow
      );
      placed.add(normalizedSegmentId);
      list.appendChild(fallback);

      if (nativeRow) setSectionVisible(nativeRow, false);
    }

    for (const row of rows) {
      if (consumedNative.has(row)) continue;

      const playlistId = extractPlaylistId(row, isLegacy, titleToId);
      const normalizedId = playlistId ? normalizePlaylistId(playlistId) : null;
      if (normalizedId && placed.has(normalizedId)) {
        setSectionVisible(row, false);
        continue;
      }
      row.classList.add(FOLDER_ROW_CLASS);
      row.style.order = String(orderIndex++);
      row.removeAttribute(PARENT_FOLDERS_ATTR);
      row.style.removeProperty("padding-left");
    }

    hideNonPlaylistRows(list, isLegacy);
    list.setAttribute(ENHANCED_ATTR, "true");
    enhancedLists.set(list, {
      rowCount: rows.length,
      revision: state.revision,
      playlistCount: order.filter((segment) => segment.type === "playlist").length,
    });
    applyFolderVisibility(list);
  } finally {
    isEnhancing = false;
  }
}

async function tryEnhanceSaveDialog(): Promise<void> {
  const context = findOpenSaveDialog();
  if (!context) return;

  const state = await ensureState();
  if (!state) return;

  ensureStyles();
  let menu: HTMLElement | null = null;
  for (const selector of MENU_SELECTORS) {
    const found = context.list.closest(selector);
    if (found instanceof HTMLElement) {
      menu = found;
      break;
    }
  }
  menu ??=
    context.list.closest("tp-yt-iron-dropdown") instanceof HTMLElement
      ? (context.list.closest("tp-yt-iron-dropdown") as HTMLElement)
      : context.list.parentElement instanceof HTMLElement
        ? context.list.parentElement
        : null;
  if (menu) ensureDialogSize(menu);
  enhanceSaveDialogList(context, state);
}

function scheduleEnhance(): void {
  if (enhanceTimer) clearTimeout(enhanceTimer);
  enhanceTimer = setTimeout(() => {
    enhanceTimer = null;
    void tryEnhanceSaveDialog();
  }, 50);
  setTimeout(() => void tryEnhanceSaveDialog(), 250);
  setTimeout(() => void tryEnhanceSaveDialog(), 600);
}

function onDomChange(mutations: MutationRecord[]): void {
  if (isEnhancing) return;

  let shouldEnhance = false;

  for (const mutation of mutations) {
    const target = mutation.target;
    if (!(target instanceof Element)) continue;

    const enhancedList = target.closest(`[${ENHANCED_ATTR}]`);
    if (enhancedList instanceof HTMLElement) {
      if (mutation.type !== "childList") continue;
      const isLegacy = enhancedList.id === "playlists";
      const addedNativeRow = [...mutation.addedNodes].some((node) =>
        isNativePlaylistRow(node, isLegacy)
      );
      const removedNativeRow = [...mutation.removedNodes].some((node) =>
        isNativePlaylistRow(node, isLegacy)
      );
      if (addedNativeRow || removedNativeRow) shouldEnhance = true;
      continue;
    }

    for (const node of mutation.addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.matches(MENU_SELECTORS.join(","))) {
        shouldEnhance = true;
        break;
      }
      if (node.querySelector(MENU_SELECTORS.join(","))) {
        shouldEnhance = true;
        break;
      }
    }

    if (shouldEnhance) break;
  }

  if (!shouldEnhance) {
    const context = findOpenSaveDialog();
    if (context && !context.list.hasAttribute(ENHANCED_ATTR)) {
      shouldEnhance = true;
    }
  }

  if (shouldEnhance) scheduleEnhance();
}

export function mountSaveDialogEnhancer(): void {
  ensureStyles();
  bindDocumentInteractions();

  void ensureState().then(() => {
    scheduleEnhance();
  });

  onStateChanged((state) => {
    latestState = state;
    scheduleEnhance();
  });

  if (observer) return;

  observer = new MutationObserver(onDomChange);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  document.addEventListener("yt-navigate-finish", scheduleEnhance);
}
