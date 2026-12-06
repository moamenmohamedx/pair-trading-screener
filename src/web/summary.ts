// Today's answer in numbers: what the summary strip, the top bar and the row count say.
import type { Screen } from "../server/screen";
import { isSetup } from "../stats/score";
import { formatCount } from "./format";

export interface ScreenCounts {
  /** Pairs that are a setup today (the rule in score.ts). */
  setups: number;
  strong: number;
  /** The pairs listed: the server sends only the cointegrated ones. */
  cointegrated: number;
  tested: number;
  skipped: number;
}

export function screenCounts(screen: Screen): ScreenCounts {
  let setups = 0;
  let strong = 0;
  for (const p of screen.pairs) {
    if (isSetup({ stretch: p.stretch, label: p.score.label })) setups++;
    if (p.score.label === "Strong") strong++;
  }
  return { setups, strong, cointegrated: screen.pairs.length, tested: screen.pairsTested, skipped: screen.skipped.length };
}

/** The live row count: "Showing 7 of 1,204 cointegrated pairs". */
export function rowCountText(shown: number, counts: ScreenCounts): string {
  return `Showing ${formatCount(shown)} of ${formatCount(counts.cointegrated)} cointegrated pairs`;
}
