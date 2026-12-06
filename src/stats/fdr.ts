// Adjusted p-value: Benjamini-Hochberg across every pair in the screen, the same as
// statsmodels' multipletests(p, method="fdr_bh")[1]. With the m p-values in rising order,
// p_(i) * m / i, then a running minimum taken from the largest down, capped at 1.
// Returned in the input order.

export function benjaminiHochberg(pValues: readonly number[]): number[] {
  const m = pValues.length;
  const order = pValues.map((_, i) => i).sort((x, y) => pValues[x]! - pValues[y]!);
  const adjusted = new Array<number>(m);
  let running = 1;
  for (let rank = m; rank >= 1; rank--) {
    const i = order[rank - 1]!;
    running = Math.min(running, (pValues[i]! * m) / rank);
    adjusted[i] = running;
  }
  return adjusted;
}
