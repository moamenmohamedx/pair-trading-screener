// The screen's keyboard (design.md "Keyboard"): which command a key press means, and where the
// selection moves.

export type KeyCommand = "up" | "down" | "open" | "focusSearch" | "toggleSetups" | "clearSearch";

export interface KeyContext {
  /** Focus is in a text field, where every key is typing. */
  typing: boolean;
  /** Focus is on a button or link, which Enter presses. */
  onControl: boolean;
  /** Focus is in an open menu, popover or dialog, which handles its own keys and closes on Esc. */
  inPanel: boolean;
  searchHasText: boolean;
}

export function keyCommand(key: string, { typing, onControl, inPanel, searchHasText }: KeyContext): KeyCommand | null {
  if (inPanel) return null;
  if (key === "Escape") return searchHasText ? "clearSearch" : null;
  if (typing) return null;
  if (key === "ArrowUp") return "up";
  if (key === "ArrowDown") return "down";
  if (key === "Enter") return onControl ? null : "open";
  if (key === "/") return "focusSearch";
  if (key === "s" || key === "S") return "toggleSetups";
  return null;
}

/**
 * The selected row after moving `delta` rows. Selection is a row id, so it survives filtering
 * and a refresh; it stops at the ends, and with nothing (or a row no longer shown) selected it
 * starts at the first row.
 */
export function moveSelection(rowIds: readonly string[], selectedId: string | null, delta: number): string | null {
  if (rowIds.length === 0) return null;
  const at = selectedId === null ? -1 : rowIds.indexOf(selectedId);
  if (at === -1) return rowIds[0]!;
  return rowIds[Math.max(0, Math.min(rowIds.length - 1, at + delta))]!;
}
