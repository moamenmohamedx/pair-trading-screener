// The committed reference answers (reference/cases.json, written by reference/generate.py)
// and the tolerance every statistic is held to. Used by the src/stats tests only; the app never reads it.
import { expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface ReferenceCase {
  name: string;
  a: number[];
  b: number[];
  alpha: number;
  beta: number;
  residuals: number[];
  stat: number;
  usedLag: number;
  pValue: number;
  cointegrated: boolean;
  stretch: number;
}

export const reference = JSON.parse(readFileSync(join(import.meta.dir, "cases.json"), "utf8")) as {
  cases: ReferenceCase[];
  mackinnon: { stat: number; pValue: number }[];
};

/** Relative difference at most 1e-6, or absolute at most 1e-9 near zero. */
export function expectClose(actual: number, expected: number, what: string): void {
  const diff = Math.abs(actual - expected);
  const ok = diff <= 1e-9 || diff <= 1e-6 * Math.abs(expected);
  if (!ok) expect(`${what}: ${actual}`).toBe(`${what}: ${expected}`);
}
