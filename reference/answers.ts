// The committed reference answers (reference/cases.json, written by reference/generate.py)
// and the tolerance every statistic is held to. Used by the src/stats tests only; the app never reads it.
import { expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Half, Score, ScoreInput } from "../src/stats/score";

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
  halves: [Half, Half];
  halfLife: number | null;
  /** The case screened alone, so its adjusted p-value is its raw one. */
  score: Score;
}

export interface ReferencePair {
  symbolA: string;
  symbolB: string;
  beta: number;
  pValue: number;
  pAdjusted: number;
  halves: [Half, Half];
  halfLife: number | null;
  score: Score;
}

export const reference = JSON.parse(readFileSync(join(import.meta.dir, "cases.json"), "utf8")) as {
  cases: ReferenceCase[];
  mackinnon: { stat: number; pValue: number }[];
  noReversion: { a: number[]; b: number[]; beta: number; halfLife: null };
  fdr: { pValues: number[]; adjusted: number[] };
  /** Four coins screened together: every pair, Benjamini-Hochberg across all of them. */
  screen: { closes: Record<string, number[]>; pairs: ReferencePair[] };
  scoreRules: { name: string; input: ScoreInput; expected: Score }[];
  /** 46 coins screened together: all 1,035 pairs' raw p-values, Benjamini-Hochberg across all of them. */
  fdrScreen: {
    closes: Record<string, number[]>;
    pairs: { symbolA: string; symbolB: string; pValue: number; pAdjusted: number }[];
  };
};

/** Relative difference at most 1e-6, or absolute at most 1e-9 near zero. */
export function expectClose(actual: number, expected: number, what: string): void {
  const diff = Math.abs(actual - expected);
  const ok = diff <= 1e-9 || diff <= 1e-6 * Math.abs(expected);
  if (!ok) expect(`${what}: ${actual}`).toBe(`${what}: ${expected}`);
}
