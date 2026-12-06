// ADF statistic: statsmodels' adfuller(e, regression="n", autolag="AIC") with its default
// maxlag = min(n // 2 - 1, ceil(12 * (n / 100) ** 0.25)). Every lag 0..maxlag is fitted on
// the same maxlag-trimmed sample, the lowest AIC wins (ties go to the smaller lag), and the
// chosen lag is refitted on its own longer sample. The statistic is the t-value of the
// lagged level.
//
// The regression for lag p is, with no constant:
//   d_t = g * x_t + c_1 * d_(t-1) + ... + c_p * d_(t-p) + u_t,   where d_t = x_(t+1) - x_t.

import { leastSquares, type LeastSquares } from "./ols";

export interface AdfResult {
  stat: number;
  usedLag: number;
}

export function adfStatistic(x: readonly number[]): AdfResult {
  const n = x.length;
  const maxLag = Math.min(Math.floor(n / 2) - 1, Math.ceil(12 * Math.pow(n / 100, 1 / 4)));
  if (maxLag < 0) throw new Error(`ADF needs more observations than ${n}`);
  const d = x.slice(1).map((xi, t) => xi - x[t]!);

  // Fit lag p on the rows t = start .. d.length - 1.
  const fit = (p: number, start: number): LeastSquares => {
    const rows = d.length - start;
    const column = (f: (t: number) => number) => Array.from({ length: rows }, (_, r) => f(start + r));
    const columns = [column((t) => x[t]!)];
    for (let i = 1; i <= p; i++) columns.push(column((t) => d[t - i]!));
    return leastSquares(d.slice(start), columns);
  };

  let bestLag = 0;
  let bestAic = Infinity;
  for (let p = 0; p <= maxLag; p++) {
    const { ssr } = fit(p, maxLag);
    const nobs = d.length - maxLag;
    const llf = (-nobs / 2) * (Math.log(2 * Math.PI) + Math.log(ssr / nobs) + 1);
    const aic = -2 * llf + 2 * (p + 1);
    if (aic < bestAic) {
      bestAic = aic;
      bestLag = p;
    }
  }

  const final = fit(bestLag, bestLag);
  return { stat: final.coefficients[0]! / final.standardErrors[0]!, usedLag: bestLag };
}
