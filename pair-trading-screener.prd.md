# PRD: Crypto Pair-Trading Screener (proof of concept)

**Owner:** moamenmohamedx · **Status:** Draft v1 · **Date:** 2026-12-06
**Context:** Personal proof of concept, built during the Dynamous AI Software Factory bootcamp to learn Archon on a project the owner actually cares about.

---

## 1. Problem Statement

A discretionary crypto trader who is learning **pair trading** (a market-neutral strategy: long one coin, short another, profit when their spread reverts) has no quick, trustworthy way to answer the daily question:

> *"Right now, which crypto pairs have a statistically real long-run relationship, and which of them are stretched far enough from it to be worth a look?"*

Answering it by hand means pulling price history for dozens of coins, testing thousands of pair combinations, estimating hedge ratios, and computing spread z-scores. That isn't practical on TradingView alone, and done casually it's **statistically dangerous**: with ~5,000 pairs, hundreds will look cointegrated by pure chance, and highly correlated crypto prices (everything moves with BTC) look related without actually mean-reverting.

**Cost of not solving it:** either the trader doesn't trade pairs at all, or trades pairs picked by eye or by correlation. That is the classic way to lose money on a relationship that was never real, or that has already broken.

## 2. Evidence

| Claim | Status |
|---|---|
| The owner trades crypto by hand and wants to add pair trading | **Observed:** owner's own statement |
| There is no existing workflow; the owner has never screened pairs | **Observed:** owner's own statement |
| Testing many pairs without correction produces many false "cointegrated" pairs | **Known statistical fact** (multiple-comparisons problem) |
| Crypto pairs on daily bars mean-revert often enough to be worth screening | **Assumption:** validate via the historical check in §4 |
| Liquidity is not a constraint at the owner's size (hundreds to low thousands USD per trade) | **Owner's judgement:** accepted for the PoC |
| Bybit's public market data is reachable from Egypt (Binance's is likely blocked) | **Assumption:** validate on the first data pull |

## 3. Thesis (why build it)

- **Why this:** a screener is the first, safest step into pair trading. It turns "which pairs?" from guesswork into a ranked, reproducible list, while the trader keeps full control of every trade.
- **Why now:** the owner is learning pair trading and an AI software factory at the same time. This project gives the factory a real, self-judged target instead of a toy.
- **Why it beats how they'd cope today:** the alternative is eyeballing ratio charts on TradingView or trusting correlation. The screener adds the things the eye can't do: **testing thousands of pairs with statistical honesty, measuring how stable a relationship is, and how fast it reverts.** TradingView stays in the loop for what the eye *is* good at.

**The non-negotiable:** every number must be **mathematically and statistically correct, and verifiable.** A screener that's fast but wrong is worse than none, because it creates false confidence.

## 4. Hypothesis

> **We believe** a daily screener that ranks Bybit USDT-perpetual pairs by cointegration quality and current spread z-score **will let me** find statistically sound mean-reversion setups **in under 10 minutes per check**, **resulting in** a short list of pairs I trust enough to inspect on TradingView and trade by hand.
>
> **We'll know we're RIGHT if,** within the first **4 weeks** of use:
> - the screener surfaces **at least 3 pairs per week** with |z| ≥ 2 and "strong" quality, **and**
> - in a historical check, those signals revert (|z| back under 0.5) within 2× their half-life **noticeably more often than random pairs** do.
>
> **We'll know we're WRONG if:**
> - flagged pairs revert **no better than random pairs**, **or**
> - most "strong" pairs **lose cointegration within 30 days**, **or**
> - **any** displayed metric disagrees with an independent reference calculation.

## 5. Target User & JTBD

- **Primary user:** the owner, a solo discretionary crypto trader on Bybit who is new to pair trading and trades by hand with hundreds to low thousands of USD per position.
- **Trigger:** opens the dashboard at any time of day, typically once a day after the daily candle closes.
- **Job to be done:** *When I want to find a pair trade, I want to see which pairs are genuinely cointegrated and currently stretched, so I can check the best few on TradingView and decide whether to trade, without doing the statistics myself.*
- **The journey:**
  1. Open the dashboard and see the screener, current as of the latest daily close.
  2. Scan: pair, current z-score, spread RSI, hedge ratio (β), half-life, quality.
  3. Filter: e.g. |z| ≥ 2, quality "strong", half-life within a range.
  4. Open a pair: spread z-score history with ±2 bands, both legs' prices, β and its stability.
  5. Click **Open in TradingView**, which opens the spread `A − β·B` ready to inspect.
  6. Decide by eye, and trade by hand in the Bybit app.
- **Non-users:** other traders (not a product for now), anyone wanting automated execution, intraday or high-frequency traders.

## 6. MVP (the thinnest end-to-end line)

**In:**
- **Universe:** Bybit USDT perpetuals, the top ~100 by volume, each with at least ~6 months of daily history (cutoff TBD, needs validation).
- **Timeframe:** daily bars only.
- **Screener table:** for every candidate pair, its cointegration quality, current z-score, RSI of the spread (`A − β·B`), hedge ratio β, half-life of mean reversion, and the date of the data.
  - Filter by |z|, quality and half-life; sort by any column.
  - "Quality" reflects **strength and stability** (the relationship holds across lookback windows and β is steady), not a single test result.
  - Results are **corrected for testing thousands of pairs**, so chance relationships are filtered out.
- **Pair detail view:** spread z-score chart with ±2 bands, both legs' prices, β, and how each number was calculated (window, method, data date).
- **Open in TradingView:** one click opens the spread chart with β pre-filled.
- **Correctness check:** every metric is verified against an independent reference calculation, with known-answer cases included.
- **Historical check:** the "better than random pairs" comparison from §4, run once to judge the bet.

**Door check:** every choice here is a **two-way door** (easy to reverse): the exchange, the universe size, the windows, the thresholds. No spike needed; build it.

## 7. Success Metrics

| Metric | Target | How measured |
|---|---|---|
| Time to a shortlist | < 10 min per check | Owner's own timing over 4 weeks |
| Actionable setups | ≥ 3 per week with \|z\| ≥ 2 and "strong" quality | Count of screener rows meeting the filter, weekly |
| Signal beats chance | Flagged pairs revert within 2× half-life noticeably more often than random pairs | Historical check (§4) |
| Relationship stability | Most "strong" pairs remain cointegrated 30 days later | Re-run the test on the same pairs 30 days on |
| Correctness | 100% agreement with the reference calculation | Correctness check (§6), on every change |

## 8. Non-goals

- **No order execution** of any kind. The owner trades by hand in the Bybit app.
- **No alerts or notifications.** The owner will build their own alert and agent system later.
- **No second exchange** (Binance or others) in the first version.
- **No intraday timeframes.**
- **No liquidity or shortability filters.** All Bybit USDT perpetuals can be shorted, and the owner's size is small.
- **No profit-and-loss backtester,** position sizing, fees or funding-rate modelling.
- **No accounts, logins or multi-user features.**
- **No replacement for TradingView** charting. The app's chart is for the statistics, and TradingView is for the eye.

## 9. Open Questions

- [ ] Is Bybit's public market data reachable from Egypt without a VPN? Confirm on the first data pull.
- [ ] The minimum history cutoff (~6 months?) and the lookback window(s) used for cointegration and the z-score.
- [ ] Exactly how "quality" combines strength, stability and half-life into one rank. The method is left to the spec.
- [ ] Which multiple-testing correction is used, and how strict it is.
- [ ] Should β be fixed over the lookback window or rolling? This affects both the z-score and the TradingView spread.
- [ ] Should the RSI period for the spread be the standard 14, or tuned to the half-life?
- [ ] How should both legs of a pair be shown in the detail view: normalised prices or the ratio?
- [ ] How much better than random counts as "noticeably" better in §4? Set a number before running the check.
