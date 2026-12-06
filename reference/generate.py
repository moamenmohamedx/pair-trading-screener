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
- Halves (pair.ts): the first half is the first floor(n / 2) closes of the window and the
  second half is the rest. Each half gets its own Engle-Granger test, which gives its beta
  (A on [B, 1]) and its raw p-value.
- Days to half-close (halflife.ts): the spread is s_t = A_t - beta * B_t, with the
  full-window beta (the same spread stretch uses). Fit OLS of
  ds_t = c + lambda * s_(t-1) + e_t, where ds_t = s_t - s_(t-1), for t = 2..T. The half-life
  is -ln(2) / lambda when lambda < 0. When lambda >= 0 the spread does not revert and the
  half-life is null.
- Adjusted p-value (fdr.ts): Benjamini-Hochberg across every pair in the screen, the same as
  multipletests(p, method="fdr_bh")[1]. With the m p-values in rising order, p_(i) * m / i,
  then a running minimum taken from the largest down, capped at 1. In the input order.
- Relationship score (score.ts), the sum of four checks:
  real:   4 if the adjusted p-value < 0.05; else 2 if the raw p-value < 0.05; else 0.
  held:   1 point for each half whose raw p-value < 0.05.
  speed:  0 if the spread does not revert (half-life null); else 2 if 3 <= half-life <= 20;
          else 1 if 1 <= half-life <= 30; else 0.
  steady: 1 point for each half whose beta has the same sign as the full-window beta and
          |beta_half - beta| <= 0.25 * |beta|.
  Label: Strong if the score >= 8 and real = 4; Weak if the score <= 4; otherwise Moderate
  (5 to 7, or 8 or more without the 4 real points).
  Setup: |stretch| >= 2 and label Strong.
"""

import json
import math
from pathlib import Path

import numpy as np
import statsmodels
import statsmodels.api as sm
from statsmodels.tsa.adfvalues import mackinnonp
from statsmodels.stats.multitest import multipletests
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


def engle_granger(a, b):
    beta = float(sm.OLS(a, np.column_stack([b, np.ones(len(b))])).fit().params[0])
    _stat, pvalue, _crit = coint(a, b, trend="c")
    return {"beta": beta, "pValue": float(pvalue)}


def halves(a, b):
    mid = len(a) // 2
    return [engle_granger(a[:mid], b[:mid]), engle_granger(a[mid:], b[mid:])]


def half_life(a, b, beta):
    s = a - beta * b
    fit = sm.OLS(np.diff(s), np.column_stack([s[:-1], np.ones(len(s) - 1)])).fit()
    lam = float(fit.params[0])
    return -math.log(2) / lam if lam < 0 else None


def score(p_value, p_adjusted, beta, halves, half_life):
    real = 4 if p_adjusted < 0.05 else 2 if p_value < 0.05 else 0
    held = sum(1 for h in halves if h["pValue"] < 0.05)
    if half_life is None:
        speed = 0
    elif 3 <= half_life <= 20:
        speed = 2
    elif 1 <= half_life <= 30:
        speed = 1
    else:
        speed = 0
    steady = sum(1 for h in halves if np.sign(h["beta"]) == np.sign(beta) and abs(h["beta"] - beta) <= 0.25 * abs(beta))
    total = real + held + speed + steady
    label = "Strong" if total >= 8 and real == 4 else "Weak" if total <= 4 else "Moderate"
    return {"real": real, "held": held, "speed": speed, "steady": steady, "total": total, "label": label}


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
    hs = halves(a, b)
    hl = half_life(a, b, beta)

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
        "halves": hs,
        "halfLife": hl,
        # Screened alone (m = 1), so the adjusted p-value is the raw one.
        "score": score(float(pvalue), float(pvalue), beta, hs, hl),
    }


def screen(series):
    """Every pair of the given coins, screened together: A is the alphabetically first symbol."""
    symbols = sorted(series)
    pairs = []
    for i, x in enumerate(symbols):
        for y in symbols[i + 1:]:
            a, b = series[x], series[y]
            eg = engle_granger(a, b)
            pairs.append({"symbolA": x, "symbolB": y, **eg, "halves": halves(a, b), "halfLife": half_life(a, b, eg["beta"])})
    adjusted = multipletests([p["pValue"] for p in pairs], method="fdr_bh")[1]
    for p, adj in zip(pairs, adjusted):
        p["pAdjusted"] = float(adj)
        p["score"] = score(p["pValue"], p["pAdjusted"], p["beta"], p["halves"], p["halfLife"])
    return {"closes": {k: v.tolist() for k, v in series.items()}, "pairs": pairs}


def fdr_screen():
    """46 coins, every one of their 1,035 pairs: the raw p-value and Benjamini-Hochberg across all
    of them. Ten clusters of three coins share a walk plus AR(1) noise, so some pairs stay
    significant after adjusting; the other 16 coins are independent walks. Its own seed, so the
    cases above keep their numbers."""
    fdr_rng = np.random.default_rng(20261207)

    def walk(start):
        return start + np.cumsum(fdr_rng.normal(0.0, 1.0, N))

    def noise(phi, scale):
        e = np.zeros(N + 50)
        shocks = fdr_rng.normal(0.0, scale, N + 50)
        for t in range(1, len(e)):
            e[t] = phi * e[t - 1] + shocks[t]
        return e[50:]

    series = []
    for _ in range(10):
        common = walk(300.0)
        for _ in range(3):
            series.append(fdr_rng.uniform(0.5, 2.0) * common + noise(fdr_rng.uniform(0.3, 0.9), fdr_rng.uniform(0.3, 1.5)))
    series += [walk(300.0) for _ in range(16)]
    closes = {f"F{i:02d}USDT": np.round(x, 6) for i, x in enumerate(series)}
    assert all((x > 0).all() for x in closes.values()), "every price must be positive"

    symbols = sorted(closes)
    pairs = []
    for i, x in enumerate(symbols):
        for y in symbols[i + 1:]:
            _stat, pvalue, _crit = coint(closes[x], closes[y], trend="c")
            pairs.append({"symbolA": x, "symbolB": y, "pValue": float(pvalue)})
    adjusted = multipletests([p["pValue"] for p in pairs], method="fdr_bh")[1]
    for p, adj in zip(pairs, adjusted):
        p["pAdjusted"] = float(adj)
    assert len(pairs) >= 1000
    assert any(p["pAdjusted"] < 0.05 for p in pairs), "some pairs must survive the adjustment"
    assert any(p["pValue"] < 0.05 <= p["pAdjusted"] for p in pairs), "BH must take a pair across the 5% cut-off"
    # No adjusted p-value sits within the tolerance of the cut-off, so which pairs are listed is exact.
    assert all(abs(p["pAdjusted"] - 0.05) > 1e-6 for p in pairs)
    return {"closes": {k: v.tolist() for k, v in closes.items()}, "pairs": pairs}


def no_reversion():
    # A spread that grows away from its level: lambda > 0, so it does not revert.
    t = np.arange(N)
    a = np.round(100.0 * 1.01**t + np.sin(t), 6)
    b = np.round(50.0 + 0.1 * t, 6)
    assert half_life(a, b, 0.0) is None
    return {"a": a.tolist(), "b": b.tolist(), "beta": 0.0, "halfLife": None}


def score_rules():
    """Hand-picked inputs on every edge of the score, with the points from the rules above."""
    def h(p1, b1, p2, b2):
        return [{"pValue": p1, "beta": b1}, {"pValue": p2, "beta": b2}]

    good = h(0.01, 1.0, 0.01, 1.1)
    rows = [
        ("all checks pass", 0.001, 0.01, 1.0, good, 10.0),
        ("half-life exactly 1", 0.001, 0.01, 1.0, good, 1.0),
        ("half-life just under 1", 0.001, 0.01, 1.0, good, 0.999),
        ("half-life exactly 3", 0.001, 0.01, 1.0, good, 3.0),
        ("half-life just under 3", 0.001, 0.01, 1.0, good, 2.999),
        ("half-life exactly 20", 0.001, 0.01, 1.0, good, 20.0),
        ("half-life just over 20", 0.001, 0.01, 1.0, good, 20.001),
        ("half-life exactly 30", 0.001, 0.01, 1.0, good, 30.0),
        ("half-life just over 30", 0.001, 0.01, 1.0, good, 30.001),
        ("does not revert", 0.001, 0.01, 1.0, good, None),
        ("beta sign flips in one half", 0.001, 0.01, 1.0, h(0.01, -1.0, 0.01, 1.0), 10.0),
        ("negative beta, flips in one half", 0.001, 0.01, -2.0, h(0.01, -2.2, 0.01, 2.0), 10.0),
        ("beta drifts exactly 25%", 0.001, 0.01, 2.0, h(0.01, 2.5, 0.01, 1.5), 10.0),
        ("beta drifts just over 25%", 0.001, 0.01, 2.0, h(0.01, 2.5002, 0.01, 1.4998), 10.0),
        ("real only before adjusting, score 8", 0.01, 0.2, 1.0, good, 10.0),
        ("adjusted p exactly 0.05", 0.01, 0.05, 1.0, good, 10.0),
        ("raw p exactly 0.05", 0.05, 0.3, 1.0, good, 10.0),
        ("a half's p exactly 0.05", 0.001, 0.01, 1.0, h(0.05, 1.0, 0.01, 1.0), 10.0),
        ("score 8 with 4 real points", 0.001, 0.01, 1.0, h(0.2, 1.0, 0.3, 1.0), 10.0),
        ("score 7", 0.001, 0.01, 1.0, h(0.2, 1.0, 0.3, 1.0), 25.0),
        ("score 5", 0.2, 0.6, 1.0, h(0.01, 1.0, 0.3, 1.0), 10.0),
        ("score 4", 0.2, 0.6, 1.0, h(0.01, 1.0, 0.01, 3.0), 2.0),
        ("nothing passes", 0.6, 0.9, 1.0, h(0.5, -1.0, 0.7, 5.0), None),
    ]
    return [
        {
            "name": name,
            "input": {"pValue": p, "pAdjusted": adj, "beta": beta, "halves": hs, "halfLife": hl},
            "expected": score(p, adj, beta, hs, hl),
        }
        for name, p, adj, beta, hs, hl in rows
    ]


def main():
    raw = inputs()
    cases = [case(name, a, b) for name, (a, b) in raw.items()]
    by_name = {c["name"]: c for c in cases}
    assert by_name["ar2-residual"]["usedLag"] > 0, "AIC must pick a lag above 0 in one case"
    assert any(c["stat"] <= -2.62 for c in cases), "a case must use the small-p polynomial"
    assert any(c["stat"] > -2.62 for c in cases), "a case must use the large-p polynomial"
    assert any(c["cointegrated"] for c in cases) and not all(c["cointegrated"] for c in cases)
    assert 0.05 < by_name["borderline"]["pValue"] < 0.10, "a case must sit just above the 5% cut-off"

    assert any(c["halfLife"] is not None and 3 <= c["halfLife"] <= 20 for c in cases), "a case must close in 3-20 days"

    # Two cointegrated pairs and the four cross pairs between them, screened together.
    rounded = {k: np.round(v, 6) for k, v in raw.items()}
    screened = screen({
        "AUSDT": rounded["cointegrated"][0], "BUSDT": rounded["cointegrated"][1],
        "CUSDT": rounded["ar2-residual"][0], "DUSDT": rounded["ar2-residual"][1],
    })
    assert any(p["pValue"] < 0.05 <= p["pAdjusted"] for p in screened["pairs"]), "BH must take a pair across the 5% cut-off"
    rules = score_rules()
    assert {r["expected"]["label"] for r in rules} == {"Strong", "Moderate", "Weak"}
    assert {r["expected"]["total"] for r in rules} >= {4, 5, 7, 8}

    # Ties and a zero pin the ranking and the running minimum.
    fdr_p = [0.01, 0.04, 0.03, 0.04, 0.0, 0.5, 0.02, 0.9, 0.04, 0.2]

    grid = [-20, -18.9, -6, -4, -3.5, -3, -2.62, -2.5, -1, 0, 0.5, 1]
    out = {
        "statsmodels": statsmodels.__version__,
        "cases": cases,
        "mackinnon": [{"stat": t, "pValue": float(mackinnonp(t, regression="c", N=2))} for t in grid],
        "noReversion": no_reversion(),
        "fdr": {"pValues": fdr_p, "adjusted": [float(x) for x in multipletests(fdr_p, method="fdr_bh")[1]]},
        "screen": screened,
        "scoreRules": rules,
        "fdrScreen": fdr_screen(),
    }
    path = Path(__file__).with_name("cases.json")
    path.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    for c in cases:
        print(f"{c['name']}: beta={c['beta']:.4f} stat={c['stat']:.3f} lag={c['usedLag']} p={c['pValue']:.4f} z={c['stretch']:.3f} hl={c['halfLife']} score={c['score']}")
    for p in screened["pairs"]:
        print(f"{p['symbolA']}/{p['symbolB']}: p={p['pValue']:.4f} adj={p['pAdjusted']:.4f} hl={p['halfLife']} score={p['score']}")
    fdr = out["fdrScreen"]["pairs"]
    print(f"fdrScreen: {len(fdr)} pairs, {sum(p['pValue'] < 0.05 for p in fdr)} raw p < 0.05, {sum(p['pAdjusted'] < 0.05 for p in fdr)} adjusted p < 0.05")


if __name__ == "__main__":
    main()
