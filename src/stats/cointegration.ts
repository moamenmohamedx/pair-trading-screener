// Engle-Granger: statsmodels' coint(A, B, trend="c"): the hedge-ratio regression, then the
// ADF statistic of its residuals, then MacKinnon's p-value (constant, N = 2). When the
// regression's R^2 is at least 1 - 100 * sqrt(machine epsilon) the series are treated as
// perfectly colinear: statistic -infinity, p-value 0.
// Cointegrated: p-value < 0.05.

import { adfStatistic } from "./adf";
import { mackinnonPValue } from "./mackinnon";
import { hedgeRatio } from "./ols";

export interface EngleGranger {
  alpha: number;
  beta: number;
  stat: number;
  pValue: number;
  cointegrated: boolean;
  /** Lagged differences the ADF regression chose by AIC. */
  usedLag: number;
}

const COLINEAR_R2 = 1 - 100 * Math.sqrt(Number.EPSILON);

export function engleGranger(a: readonly number[], b: readonly number[]): EngleGranger {
  const { alpha, beta, residuals, rSquared } = hedgeRatio(a, b);
  const { stat, usedLag } = rSquared < COLINEAR_R2 ? adfStatistic(residuals) : { stat: -Infinity, usedLag: 0 };
  const pValue = mackinnonPValue(stat);
  return { alpha, beta, stat, pValue, cointegrated: pValue < 0.05, usedLag };
}
