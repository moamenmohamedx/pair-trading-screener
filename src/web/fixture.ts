// Synthetic screen rows for the speed test and `scripts/ui-fixture.ts`: deterministic, with
// scores from score.ts, so the table can be tried at 10,000 rows without a refresh.
import type { PairRow } from "../server/screen";
import { relationshipScore } from "../stats/score";

/**
 * `n` pairs of made-up coins, sorted as the server sends them (largest |stretch| first). About
 * `cointegrated` of them (all, by default, as the screen lists only those) have an adjusted
 * p-value below 0.05.
 */
export function fixtureRows(n: number, { seed = 1, cointegrated = 1 } = {}): PairRow[] {
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const coins = Math.ceil((1 + Math.sqrt(1 + 8 * n)) / 2);
  const symbols = Array.from({ length: coins }, (_, i) => `C${i.toString(36).toUpperCase().padStart(3, "0")}USDT`);
  const rows: PairRow[] = [];
  for (let i = 0; i < coins && rows.length < n; i++) {
    for (let j = i + 1; j < coins && rows.length < n; j++) {
      const pAdjusted = random() < cointegrated ? 0.05 * random() ** 2 : 0.05 + 0.95 * random();
      const pValue = pAdjusted * random();
      const beta = (random() - 0.3) * 10 ** (4 * random() - 2);
      const halves: PairRow["halves"] = [
        { pValue: random() ** 2, beta: beta * (0.7 + 0.6 * random()) },
        { pValue: random() ** 2, beta: beta * (0.7 + 0.6 * random()) },
      ];
      const halfLife = random() < 0.1 ? null : 1 + 40 * random();
      rows.push({
        symbolA: symbols[i]!,
        symbolB: symbols[j]!,
        alpha: random(),
        beta,
        stat: -1 - 4 * random(),
        pValue,
        pAdjusted,
        cointegrated: pValue < 0.05,
        stretch: (random() - 0.5) * 6,
        usedLag: Math.floor(4 * random()),
        halfLife,
        halves,
        score: relationshipScore({ pValue, pAdjusted, beta, halves, halfLife }),
      });
    }
  }
  return rows.sort((a, b) => Math.abs(b.stretch) - Math.abs(a.stretch));
}
