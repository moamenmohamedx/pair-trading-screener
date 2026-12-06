import type { PairRow } from "../server/screen";

/**
 * The rows the table shows: |stretch| at least `minStretch` (blank means no minimum), and
 * `coin` found in either symbol, ignoring case. The server sends pairs sorted by |stretch|;
 * filtering keeps that order.
 */
export function filterRows(pairs: readonly PairRow[], minStretch: string, coin: string): PairRow[] {
  const min = Number(minStretch) || 0;
  const search = coin.trim().toUpperCase();
  return pairs.filter(
    (p) => Math.abs(p.stretch) >= min && (!search || p.symbolA.includes(search) || p.symbolB.includes(search)),
  );
}
