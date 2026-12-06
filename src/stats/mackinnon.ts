// P-value: MacKinnon's (1994) asymptotic p-value for a regression with a constant and N = 2
// series, as statsmodels' mackinnonp(stat, regression="c", N=2) computes it (the p-value
// coint reports). Above tau_max it is 1, below tau_min it is 0; otherwise it is
// Phi(c0 + c1 * stat + c2 * stat^2 [+ c3 * stat^3]), with the small-p coefficients when
// stat <= tau_star and the large-p ones above it.
//
// The coefficients are the scaled arrays statsmodels uses at run time
// (_tau_smallps["c"][1] and _tau_largeps["c"][1] in statsmodels 0.15), not the raw
// tau_c_* tables, which it multiplies by scaling vectors first.

const TAU_MAX = 0.92;
const TAU_MIN = -18.86;
const TAU_STAR = -2.62;
const SMALL_P = [2.92, 1.5012, 0.039796];
const LARGE_P = [2.1945, 0.64695, -0.29198, -0.042377];

export function mackinnonPValue(stat: number): number {
  if (stat > TAU_MAX) return 1;
  if (stat < TAU_MIN) return 0;
  const coef = stat <= TAU_STAR ? SMALL_P : LARGE_P;
  const z = coef.reduceRight((acc, c) => acc * stat + c, 0);
  return normalCdf(z);
}

/** Standard normal CDF, accurate to about 1e-15 (W. J. Cody's rational erfc, 1969). */
export function normalCdf(z: number): number {
  return 0.5 * erfc(-z / Math.SQRT2);
}

// Cody's coefficients, as used by many libm implementations of erf/erfc.
const A = [3.1611237438705656, 113.86415415105016, 377.485237685302, 3209.3775891384694, 0.18577770618460315];
const B = [23.601290952344122, 244.02463793444417, 1282.6165260773723, 2844.236833439171];
const C = [
  0.5641884969886701, 8.883149794388377, 66.11919063714163, 298.635138197400131, 881.952221241769090,
  1712.04761263407058, 2051.07837782607147, 1230.33935479799725, 2.15311535474403846e-8,
];
const D = [
  15.7449261107098347, 117.693950891312499, 537.181101862009858, 1621.38957456669019, 3290.79923573345963,
  4362.61909014324716, 3439.36767414372164, 1230.33935480374942,
];
const P = [0.305326634961232344, 0.360344899949804439, 0.125781726111229246, 0.0160837851487422766, 6.58749161529837803e-4, 0.0163153871373020978];
const Q = [2.56852019228982242, 1.87295284992346725, 0.527905102951428412, 0.0605183413124413191, 0.00233520497626869185];
const SQRPI = 0.56418958354775628695; // 1 / sqrt(pi)

function erfc(x: number): number {
  const y = Math.abs(x);
  let result: number;
  if (y <= 0.46875) {
    const ysq = y > 1.11e-16 ? y * y : 0;
    let num = A[4]! * ysq;
    let den = ysq;
    for (let i = 0; i < 3; i++) {
      num = (num + A[i]!) * ysq;
      den = (den + B[i]!) * ysq;
    }
    const erf = (x * (num + A[3]!)) / (den + B[3]!);
    return 1 - erf;
  } else if (y <= 4) {
    let num = C[8]! * y;
    let den = y;
    for (let i = 0; i < 7; i++) {
      num = (num + C[i]!) * y;
      den = (den + D[i]!) * y;
    }
    result = (num + C[7]!) / (den + D[7]!);
  } else {
    const ysq = 1 / (y * y);
    let num = P[5]! * ysq;
    let den = ysq;
    for (let i = 0; i < 4; i++) {
      num = (num + P[i]!) * ysq;
      den = (den + Q[i]!) * ysq;
    }
    result = (ysq * (num + P[4]!)) / (den + Q[4]!);
    result = (SQRPI - result) / y;
  }
  // exp(-y^2) split into two factors to keep its precision.
  const ysq = Math.trunc(y * 16) / 16;
  const del = (y - ysq) * (y + ysq);
  result *= Math.exp(-ysq * ysq) * Math.exp(-del);
  return x < 0 ? 2 - result : result;
}
