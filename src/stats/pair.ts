// One pair over its window: the full-window Engle-Granger test, the same test on each half
// of the window (the first floor(n / 2) closes, then the rest), the stretch and the days to
// half-close on the full-window spread. The adjusted p-value and the score need every pair
// in the screen, so the screen adds them.
// It uses only the closes it is given, so the values for day T read nothing after T.

import { engleGranger, type EngleGranger } from "./cointegration";
import { halfLife } from "./halflife";
import type { Half } from "./score";
import { stretch } from "./zscore";

export interface PairAnalysis extends EngleGranger {
  halves: [Half, Half];
  stretch: number;
  halfLife: number | null;
}

export function analysePair(a: readonly number[], b: readonly number[]): PairAnalysis {
  const eg = engleGranger(a, b);
  const mid = Math.floor(a.length / 2);
  const half = (x: readonly number[], y: readonly number[]): Half => {
    const { pValue, beta } = engleGranger(x, y);
    return { pValue, beta };
  };
  return {
    ...eg,
    halves: [half(a.slice(0, mid), b.slice(0, mid)), half(a.slice(mid), b.slice(mid))],
    stretch: stretch(a, b, eg.beta),
    halfLife: halfLife(a, b, eg.beta),
  };
}
