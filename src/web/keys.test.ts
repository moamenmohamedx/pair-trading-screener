import { expect, test } from "bun:test";
import { keyCommand, moveSelection, type KeyContext } from "./keys";

const idle: KeyContext = { typing: false, onControl: false, inPanel: false, searchHasText: false };

test("the screen's keys", () => {
  expect(keyCommand("ArrowUp", idle)).toBe("up");
  expect(keyCommand("ArrowDown", idle)).toBe("down");
  expect(keyCommand("Enter", idle)).toBe("open");
  expect(keyCommand("/", idle)).toBe("focusSearch");
  expect(keyCommand("s", idle)).toBe("toggleSetups");
  expect(keyCommand("S", idle)).toBe("toggleSetups");
  expect(keyCommand("x", idle)).toBeNull();
});

test("while typing in a field, only Esc is a command", () => {
  const typing = { ...idle, typing: true, searchHasText: true };
  for (const key of ["s", "S", "/", "ArrowDown", "ArrowUp", "Enter"]) expect(keyCommand(key, typing)).toBeNull();
  expect(keyCommand("Escape", typing)).toBe("clearSearch");
});

test("Esc clears the search; an open panel takes its own Esc and keys first", () => {
  expect(keyCommand("Escape", { ...idle, searchHasText: true })).toBe("clearSearch");
  expect(keyCommand("Escape", idle)).toBeNull();
  const inPanel = { ...idle, inPanel: true, searchHasText: true };
  for (const key of ["Escape", "ArrowDown", "s", "Enter"]) expect(keyCommand(key, inPanel)).toBeNull();
});

test("Enter on a focused button presses the button; the other keys still work there", () => {
  const onControl = { ...idle, onControl: true };
  expect(keyCommand("Enter", onControl)).toBeNull();
  expect(keyCommand("ArrowDown", onControl)).toBe("down");
  expect(keyCommand("s", onControl)).toBe("toggleSetups");
});

test("the selection starts at the first row, moves by id and stops at the ends", () => {
  const ids = ["A/B", "A/C", "B/C"];
  expect(moveSelection(ids, null, 1)).toBe("A/B");
  expect(moveSelection(ids, null, -1)).toBe("A/B");
  expect(moveSelection(ids, "A/B", 1)).toBe("A/C");
  expect(moveSelection(ids, "B/C", 1)).toBe("B/C");
  expect(moveSelection(ids, "A/B", -1)).toBe("A/B");
  // A selected row filtered out of view starts over at the first row.
  expect(moveSelection(ids, "X/Y", 1)).toBe("A/B");
  expect(moveSelection([], "A/B", 1)).toBeNull();
});
