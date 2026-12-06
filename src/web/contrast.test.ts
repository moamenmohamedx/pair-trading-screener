// Every text and background pair in use meets WCAG AA (design.md "Tokens"): 4.5:1 for text,
// 3:1 for UI parts. The colours are read from the one place they are defined, index.css.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "index.css"), "utf8");
const token = (name: string): string => {
  const hex = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6});`))?.[1];
  if (!hex) throw new Error(`--color-${name} is not defined in index.css`);
  return hex;
};

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

const SURFACES = ["bg", "surface", "surface-2"];
const TEXT = ["text", "text-muted", "accent", "up", "down", "strong", "moderate", "warn", "danger"];

/** Every [foreground, background, minimum] the interface draws. */
const USED_PAIRS: [string, string, number][] = [
  ...TEXT.flatMap((fg) => SURFACES.map((bg): [string, string, number] => [fg, bg, 4.5])),
  ["bg", "accent", 4.5], // the primary button and selected text
  ...SURFACES.map((bg): [string, string, number] => ["accent", bg, 3]), // the focus ring and the slider
];

test("every text and background pair in use meets WCAG AA", () => {
  const failing = USED_PAIRS.filter(([fg, bg, min]) => ratio(token(fg), token(bg)) < min).map(
    ([fg, bg, min]) => `${fg} on ${bg}: ${ratio(token(fg), token(bg)).toFixed(2)} < ${min}`,
  );
  expect(failing).toEqual([]);
});

// text-faint and weak (#5B6370) are about 3:1, below AA for text: faint is kept for disabled
// controls (which WCAG exempts) and weak for score-bar segments, never for readable text.
test("text-faint and weak never colour readable text", () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")) {
        for (const m of readFileSync(path, "utf8").matchAll(/(\S*)text-(?:text-faint|weak)\b/g)) {
          if (!m[1]!.endsWith("disabled:")) offenders.push(`${entry.name}: ${m[0]}`);
        }
      }
    }
  };
  walk(import.meta.dir);
  expect(offenders).toEqual([]);
});

test("a missing token fails rather than passing silently", () => {
  expect(() => token("nope")).toThrow("--color-nope is not defined");
});
