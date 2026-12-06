// Days to half-close (half-life of mean reversion): the spread is s_t = A_t - beta * B_t,
// with the full-window beta (the same spread stretch uses). Fit OLS of
//   ds_t = c + lambda * s_(t-1) + e_t,   where ds_t = s_t - s_(t-1), for t = 2..T.
// The half-life is -ln(2) / lambda when lambda < 0. When lambda >= 0 the spread does not
// revert and the half-life is null.
// It uses only the closes it is given, so the value for day T reads nothing after T.

import { leastSquares } from "./ols";

export function halfLife(a: readonly number[], b: readonly number[], beta: number): number | null {
  if (a.length !== b.length || a.length < 3) throw new Error("half-life needs two series of the same length, at least 3");
  const s = a.map((ai, i) => ai - beta * b[i]!);
  const lagged = s.slice(0, -1);
  const change = s.slice(1).map((x, i) => x - lagged[i]!);
  const lambda = leastSquares(change, [lagged, lagged.map(() => 1)]).coefficients[0]!;
  return lambda < 0 ? -Math.LN2 / lambda : null;
}
