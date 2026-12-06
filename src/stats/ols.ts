// Hedge ratio: ordinary least squares of A on [B, 1]. Gives alpha (the constant),
// beta (the hedge ratio) and the residuals e = A - alpha - beta * B.
//
// The solver is a Householder QR, not the normal equations: the ADF lag search fits up to
// 15 columns of lagged differences, and the normal equations lose too many digits there to
// hold the 1e-6 tolerance against statsmodels.

export interface LeastSquares {
  coefficients: number[];
  residuals: number[];
  ssr: number;
  standardErrors: number[];
}

/** Least squares of y on the given columns (each as long as y), with no constant added. */
export function leastSquares(y: readonly number[], columns: readonly (readonly number[])[]): LeastSquares {
  const n = y.length;
  const k = columns.length;
  if (n <= k) throw new Error(`least squares needs more rows (${n}) than columns (${k})`);
  const r = columns.map((c) => Float64Array.from(c)); // reduced in place to R, column by column
  const qty = Float64Array.from(y); // becomes Q^T y

  for (let j = 0; j < k; j++) {
    const cj = r[j]!;
    let norm = 0;
    for (let i = j; i < n; i++) norm += cj[i]! * cj[i]!;
    norm = Math.sqrt(norm);
    const alpha = cj[j]! > 0 ? -norm : norm;
    // Householder vector v = x - alpha * e_j, stored in a scratch array.
    const v = new Float64Array(n);
    for (let i = j; i < n; i++) v[i] = cj[i]!;
    v[j] = v[j]! - alpha;
    let vv = 0;
    for (let i = j; i < n; i++) vv += v[i]! * v[i]!;
    if (vv === 0) throw new Error("least squares columns are linearly dependent");
    const reflect = (x: Float64Array) => {
      let dot = 0;
      for (let i = j; i < n; i++) dot += v[i]! * x[i]!;
      const f = (2 * dot) / vv;
      for (let i = j; i < n; i++) x[i] = x[i]! - f * v[i]!;
    };
    for (let m = j; m < k; m++) reflect(r[m]!);
    reflect(qty);
  }

  // Back-substitution R b = (Q^T y)[0..k).
  const coefficients = new Array<number>(k).fill(0);
  for (let i = k - 1; i >= 0; i--) {
    let s = qty[i]!;
    for (let m = i + 1; m < k; m++) s -= r[m]![i]! * coefficients[m]!;
    coefficients[i] = s / r[i]![i]!;
  }

  const residuals = y.map((yi, i) => {
    let fit = 0;
    for (let m = 0; m < k; m++) fit += columns[m]![i]! * coefficients[m]!;
    return yi - fit;
  });
  const ssr = residuals.reduce((s, e) => s + e * e, 0);

  // Var(b) = sigma^2 (R^T R)^-1 = sigma^2 R^-1 R^-T, so se_i^2 = sigma^2 * sum_m (R^-1)_im^2.
  const rinv: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let c = 0; c < k; c++) {
    for (let i = c; i >= 0; i--) {
      let s = i === c ? 1 : 0;
      for (let m = i + 1; m <= c; m++) s -= r[m]![i]! * rinv[m]![c]!;
      rinv[i]![c] = s / r[i]![i]!;
    }
  }
  const sigma2 = ssr / (n - k);
  const standardErrors = rinv.map((row) => Math.sqrt(sigma2 * row.reduce((s, x) => s + x * x, 0)));

  return { coefficients, residuals, ssr, standardErrors };
}

export interface HedgeRatio {
  alpha: number;
  beta: number;
  residuals: number[];
  /** R^2 of the regression, used by the Engle-Granger colinearity guard. */
  rSquared: number;
}

/** OLS of a on [b, 1]: a_t = alpha + beta * b_t + e_t. */
export function hedgeRatio(a: readonly number[], b: readonly number[]): HedgeRatio {
  if (a.length !== b.length) throw new Error("hedge ratio needs two series of the same length");
  const fit = leastSquares(a, [b, a.map(() => 1)]);
  const mean = a.reduce((s, x) => s + x, 0) / a.length;
  const tss = a.reduce((s, x) => s + (x - mean) ** 2, 0);
  return { beta: fit.coefficients[0]!, alpha: fit.coefficients[1]!, residuals: fit.residuals, rSquared: 1 - fit.ssr / tss };
}
