import type { PairRow } from "../server/screen";
import { SETUP_MIN_STRETCH, type Label } from "../stats/score";

/** The table's filters, as typed into the inputs: blank means no limit. */
export interface Filters {
  minStretch: string;
  minScore: string;
  label: Label | "";
  minHalfLife: string;
  maxHalfLife: string;
  coin: string;
}

export const NO_FILTERS: Filters = { minStretch: "", minScore: "", label: "", minHalfLife: "", maxHalfLife: "", coin: "" };

/** Columns the table sorts on. Stretch sorts by its size, either sign. */
export type SortKey =
  | "pair"
  | "stretch"
  | "score"
  | "label"
  | "real"
  | "held"
  | "speed"
  | "steady"
  | "pAdjusted"
  | "halfLife"
  | "beta";
export interface Sort {
  key: SortKey;
  dir: "asc" | "desc";
}

/** One click: the stretched, Strong pairs, most stretched first (the setup rule in score.ts). */
export const SETUPS: { filters: Filters; sort: Sort } = {
  filters: { ...NO_FILTERS, minStretch: String(SETUP_MIN_STRETCH), label: "Strong" },
  sort: { key: "stretch", dir: "desc" },
};

const limit = (s: string) => (s.trim() === "" ? null : Number(s));

/**
 * The rows the table shows: |stretch| and score at least their minimums, the label, days to
 * half-close within its range (a spread that does not close is outside any range), and `coin`
 * found in either symbol, ignoring case. Filtering keeps the order it is given.
 */
export function filterRows(pairs: readonly PairRow[], f: Filters): PairRow[] {
  const minStretch = limit(f.minStretch) ?? 0;
  const minScore = limit(f.minScore) ?? 0;
  const minDays = limit(f.minHalfLife);
  const maxDays = limit(f.maxHalfLife);
  const search = f.coin.trim().toUpperCase();
  return pairs.filter(
    (p) =>
      Math.abs(p.stretch) >= minStretch &&
      p.score.total >= minScore &&
      (!f.label || p.score.label === f.label) &&
      ((minDays === null && maxDays === null) ||
        (p.halfLife !== null && p.halfLife >= (minDays ?? 0) && p.halfLife <= (maxDays ?? Infinity))) &&
      (!search || p.symbolA.includes(search) || p.symbolB.includes(search)),
  );
}

const LABEL_RANK: Record<Label, number> = { Weak: 0, Moderate: 1, Strong: 2 };
const SORT_VALUE: Record<SortKey, (p: PairRow) => number | string | null> = {
  pair: (p) => `${p.symbolA}/${p.symbolB}`,
  stretch: (p) => Math.abs(p.stretch),
  score: (p) => p.score.total,
  label: (p) => LABEL_RANK[p.score.label],
  real: (p) => p.score.real,
  held: (p) => p.score.held,
  speed: (p) => p.score.speed,
  steady: (p) => p.score.steady,
  pAdjusted: (p) => p.pAdjusted,
  halfLife: (p) => p.halfLife,
  beta: (p) => p.beta,
};

/** Rows sorted on one column; a spread that does not close (no half-life) sorts last either way. */
export function sortRows(rows: readonly PairRow[], { key, dir }: Sort): PairRow[] {
  const value = SORT_VALUE[key];
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((x, y) => {
    const a = value(x);
    const b = value(y);
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    return sign * (a < b ? -1 : a > b ? 1 : 0);
  });
}
