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
  | "stat"
  | "pValue"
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

/** Setups is on while both of its filters are set as SETUPS sets them. */
export function setupsOn(f: Filters): boolean {
  return f.minStretch === SETUPS.filters.minStretch && f.label === SETUPS.filters.label;
}

/** Setups on or off, keeping every other filter (a coin search survives the toggle). */
export function withSetups(f: Filters, on: boolean): Filters {
  const from = on ? SETUPS.filters : NO_FILTERS;
  return { ...f, minStretch: from.minStretch, label: from.label };
}

/** A filter shown as a removable chip; the days range is one chip, and so is Setups. */
export type ChipKey = "setups" | "minStretch" | "minScore" | "label" | "halfLife" | "coin";
export interface Chip {
  key: ChipKey;
  text: string;
}

/** The filters in use, in plain English, in the filter bar's order. */
export function activeChips(f: Filters): Chip[] {
  const chips: Chip[] = [];
  const setups = setupsOn(f);
  if (setups) chips.push({ key: "setups", text: "Setups" });
  if (!setups && f.minStretch.trim()) chips.push({ key: "minStretch", text: `Stretch ≥ ${f.minStretch.trim()}` });
  if (f.minScore.trim()) chips.push({ key: "minScore", text: `Score ≥ ${f.minScore.trim()}` });
  if (!setups && f.label) chips.push({ key: "label", text: f.label });
  const from = f.minHalfLife.trim();
  const to = f.maxHalfLife.trim();
  if (from || to) {
    const range = from && to ? `${from}–${to}` : from ? `≥ ${from}` : `≤ ${to}`;
    chips.push({ key: "halfLife", text: `Days to half-close ${range}` });
  }
  if (f.coin.trim()) chips.push({ key: "coin", text: `Coin: ${f.coin.trim().toUpperCase()}` });
  return chips;
}

/** The filters without one chip. */
export function removeChip(f: Filters, key: ChipKey): Filters {
  if (key === "setups") return withSetups(f, false);
  if (key === "halfLife") return { ...f, minHalfLife: "", maxHalfLife: "" };
  return { ...f, [key]: NO_FILTERS[key] };
}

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

/** A pair's id, the same across screens: "ADAUSDT/SOLUSDT". */
export const pairId = (p: Pick<PairRow, "symbolA" | "symbolB">) => `${p.symbolA}/${p.symbolB}`;

const LABEL_RANK: Record<Label, number> = { Weak: 0, Moderate: 1, Strong: 2 };
const SORT_VALUE: Record<SortKey, (p: PairRow) => number | string | null> = {
  pair: pairId,
  stretch: (p) => Math.abs(p.stretch),
  stat: (p) => p.stat,
  pValue: (p) => p.pValue,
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
  // Each row's value is worked out once, not in every comparison: fast enough at 10,000 rows.
  return rows
    .map((row) => ({ row, v: value(row) }))
    .sort(({ v: a }, { v: b }) => {
      if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
      return sign * (a < b ? -1 : a > b ? 1 : 0);
    })
    .map(({ row }) => row);
}
