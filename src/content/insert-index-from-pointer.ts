export type InsertAxis = "x" | "y" | "auto";
export type InsertSide = "before" | "after";
export type FolderDropMode = "nest" | "sibling";

interface PointerCoords {
  clientX: number;
  clientY: number;
}

interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Map a drop on an item to insert-before index using pointer half of the target. */
export function insertIndexFromPointer(
  baseIndex: number,
  pointer: PointerCoords,
  rect: RectLike,
  axis: InsertAxis
): number {
  return insertSideFromPointer(pointer, rect, axis) === "before"
    ? baseIndex
    : baseIndex + 1;
}

/** Which edge of the target the insert indicator should sit on. */
export function insertSideFromPointer(
  pointer: PointerCoords,
  rect: RectLike,
  axis: InsertAxis
): InsertSide {
  const midX = rect.left + rect.width / 2;
  const midY = rect.top + rect.height / 2;

  if (axis === "x") {
    return pointer.clientX < midX ? "before" : "after";
  }
  if (axis === "y") {
    return pointer.clientY < midY ? "before" : "after";
  }

  const dx = (pointer.clientX - midX) / Math.max(rect.width, 1);
  const dy = (pointer.clientY - midY) / Math.max(rect.height, 1);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx < 0 ? "before" : "after";
  }
  return dy < 0 ? "before" : "after";
}

/** Collapsed folders nest; expanded folders sibling-reorder when custom sort allows it. */
export function folderDropMode(options: {
  collapsed: boolean;
  siblingReorderEnabled: boolean;
}): FolderDropMode {
  if (options.collapsed || !options.siblingReorderEnabled) return "nest";
  return "sibling";
}

const DROP_INDICATOR_CLASSES = [
  "ypf-drop-target",
  "ypf-insert-before",
  "ypf-insert-after",
] as const;

export function clearDropIndicators(el: HTMLElement): void {
  el.classList.remove(...DROP_INDICATOR_CLASSES);
}

/** Ignore dragleave when the pointer moved into a child of the drop target. */
export function shouldClearOnDragLeave(
  currentTarget: EventTarget | null,
  relatedTarget: EventTarget | null
): boolean {
  if (!(currentTarget instanceof HTMLElement)) return false;
  if (!(relatedTarget instanceof Node)) return true;
  return !currentTarget.contains(relatedTarget);
}

export function setInsertSideIndicator(el: HTMLElement, side: InsertSide): void {
  el.classList.remove("ypf-drop-target");
  el.classList.toggle("ypf-insert-before", side === "before");
  el.classList.toggle("ypf-insert-after", side === "after");
}

export function setNestDropIndicator(el: HTMLElement): void {
  el.classList.remove("ypf-insert-before", "ypf-insert-after");
  el.classList.add("ypf-drop-target");
}
