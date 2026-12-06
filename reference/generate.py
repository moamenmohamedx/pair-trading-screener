"""Reference answers for src/stats/, computed once with statsmodels.

Run from the repository root (only when a statistic's definition changes):
    uv run --with statsmodels --with numpy --with pandas python reference/generate.py
It writes reference/cases.json, which is committed. The input series are written into the
same file, so the TypeScript tests never need Python.

Definitions, worded the same as the headers of the src/stats/ modules:

- Hedge ratio (ols.ts): ordinary least squares of A on [B, 1]. Gives alpha (the constant),
  beta (the hedge ratio) and the residuals e = A - alpha - beta * B.
- ADF statistic (adf.ts): statsmodels' adfuller(e, regression="n", autolag="AIC") with its
  default maxlag = min(n // 2 - 1, ceil(12 * (n / 100) ** 0.25)). Every lag 0..maxlag is
  fitted on the same maxlag-trimmed sample, the lowest AIC wins (ties go to the smaller lag),
  and the chosen lag is refitted on its own longer sample. The statistic is the t-value of
  the lagged level.
- P-value (mackinnon.ts): MacKinnon's (1994) asymptotic p-value for a regression with a
  constant and N = 2 series, mackinnonp(stat, regression="c", N=2).
- Engle-Granger (cointegration.ts): statsmodels' coint(A, B, trend="c"): the hedge-ratio
  regression, then the ADF statistic of its residuals, then the p-value above. When the
  regression's R^2 is at least 1 - 100 * sqrt(machine epsilon) the series are treated as
  perfectly colinear: statistic -infinity, p-value 0.
- Cointegrated: p-value < 0.05.
- Stretch (zscore.ts): spread s_t = A_t - beta * B_t over the window;
  z = (s_T - mean(s)) / std(s, ddof=1), where T is the last day.
"""

import json
import math
from pathlib import Path

import numpy as np
import statsmodels
import statsmodels.api as sm
from statsmodels.tsa.adfvalues import mackinnonp
from statsmodels.tsa.stattools import adfuller, coint

N = 180
rng = np.random.default_rng(20261206)


def random_walk(start):
    return start + np.cumsum(rng.normal(0.0, 1.0, N))


def ar_noise(phis, scale):
    e = np.zeros(N + 50)
    shocks = rng.normal(0.0, scale, N + 50)
    for t in range(len(e)):
        e[t] = shocks[t] + sum(p * e[t - i - 1] for i, p in enumerate(phis) if t - i - 1 >= 0)
    return e[50:]


def inputs():
    b1 = random_walk(100.0)
    b3 = random_walk(80.0)
    b4 = random_walk(120.0)
    return {
        "cointegrated": (3.0 + 0.7 * b1 + ar_noise([0.5], 1.0), b1),
        "independent": (random_walk(60.0), random_walk(100.0)),
        "ar2-residual": (5.0 + 1.2 * b3 + ar_noise([0.2, 0.6], 1.0), b3),
        "slow-reversion": (10.0 + 0.5 * b4 + ar_noise([0.97], 1.0), b4),
        # Drawn last so the cases above keep their numbers.
        "borderline": borderline(),
    }


def borderline():
    # Reverts, but not convincingly: its p-value lands between 0.05 and 0.10, which pins the 5% cut-off.
    b = random_walk(150.0)
    return 20.0 + 0.9 * b + ar_noise([0.9], 1.0), b


def case(name, a, b):
    # Round the inputs first so the TypeScript side reads exactly the numbers used here.
    a = np.round(a, 6)
    b = np.round(b, 6)
    assert a.min() > 0 and b.min() > 0, f"{name}: prices must be positive"

    ols = sm.OLS(a, np.column_stack([b, np.ones(N)])).fit()
    beta, alpha = float(ols.params[0]), float(ols.params[1])
    resid = ols.resid

    stat, pvalue, _crit = coint(a, b, trend="c")
    adf_stat, _p, usedlag, *_ = adfuller(resid, regression="n", autolag="AIC", result_object=False)
    assert math.isclose(stat, adf_stat, rel_tol=1e-12), name

    spread = a - beta * b
    z = (spread[-1] - spread.mean()) / spread.std(ddof=1)

    return {
        "name": name,
        "a": a.tolist(),
        "b": b.tolist(),
        "alpha": alpha,
        "beta": beta,
        "residuals": resid.tolist(),
        "stat": float(stat),
        "usedLag": int(usedlag),
        "pValue": float(pvalue),
        "cointegrated": bool(pvalue < 0.05),
        "stretch": float(z),
    }


def main():
    cases = [case(name, a, b) for name, (a, b) in inputs().items()]
    by_name = {c["name"]: c for c in cases}
    assert by_name["ar2-residual"]["usedLag"] > 0, "AIC must pick a lag above 0 in one case"
    assert any(c["stat"] <= -2.62 for c in cases), "a case must use the small-p polynomial"
    assert any(c["stat"] > -2.62 for c in cases), "a case must use the large-p polynomial"
    assert any(c["cointegrated"] for c in cases) and not all(c["cointegrated"] for c in cases)
    assert 0.05 < by_name["borderline"]["pValue"] < 0.10, "a case must sit just above the 5% cut-off"

    grid = [-20, -18.9, -6, -4, -3.5, -3, -2.62, -2.5, -1, 0, 0.5, 1]
    out = {
        "statsmodels": statsmodels.__version__,
        "cases": cases,
        "mackinnon": [{"stat": t, "pValue": float(mackinnonp(t, regression="c", N=2))} for t in grid],
    }
    path = Path(__file__).with_name("cases.json")
    path.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    for c in cases:
        print(f"{c['name']}: beta={c['beta']:.4f} stat={c['stat']:.3f} lag={c['usedLag']} p={c['pValue']:.4f} z={c['stretch']:.3f}")


if __name__ == "__main__":
    main()
