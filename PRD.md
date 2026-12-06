# Pair Screener: the crypto pairs that are really cointegrated and stretched right now

> **Release:** first release · **Kind:** web app · **Owner:** moamenmohamedx

## Problem

A discretionary crypto trader on Bybit who is learning pair trading (long one coin, short another, profit when their spread reverts) has no quick, trustworthy way to see which pairs have a real long-run relationship, and which of those are stretched far enough from it to be worth a look today. Doing it by eye or by correlation is misleading: nearly every coin moves with BTC, and among thousands of pairs hundreds look related by pure chance. The cost is either not trading pairs at all, or trading relationships that were never real or have already broken.

## Evidence

- The owner trades crypto by hand, wants to add pair trading, and has never screened pairs (the owner's own account).
- Testing ~5,000 pairs at a 5% significance level flags ~250 by chance alone (the multiple-comparisons problem; a statistical fact, not a guess).
- Liquidity is not a constraint at the owner's size, hundreds to low thousands of USD per trade (the owner's judgement).
- Assumption: Bybit's public market data is reachable from Egypt without a VPN, while Binance's likely is not. Validate on Phase 1's first refresh on the owner's machine.
- Assumption: on daily bars, enough crypto pairs are both strong and stretched to give at least 3 setups a week. Validate by the bet below.
- Assumption: pairs the screener flags revert more often than random pairs do. Validate by Phase 4's reversion check.

## Why build it, and why now

The switch: instead of eyeballing ratio charts on TradingView, the owner gets a ranked list in which every pair was tested honestly, for strength, stability and speed of reversion, and every number can be checked against a reference answer. TradingView stays in the loop for what the eye is good at: one click opens the pair's spread there. Why now: the owner is learning pair trading and an AI software factory at the same time, and this project gives the factory a real target the owner can judge themselves.

## Users and the job

- **Primary user:** the owner, a solo discretionary crypto trader on Bybit, new to pair trading, trading by hand.
- **Job:** When I want to find a pair trade, I want to see which pairs are genuinely cointegrated and currently stretched, so I can check the best few on TradingView and decide whether to trade, without doing the statistics myself.
- **Not for:** other traders, anyone wanting automated execution, intraday or high-frequency traders.

## The bet

- **Hypothesis:** If we ship the screener, the owner will find at least 3 statistically sound setups every week without doing the statistics themselves, because it tests every pair honestly and surfaces only the strong, stretched ones.
- **Signal:** the number of distinct pairs that were a setup (|z| ≥ 2 and "strong" quality) on any screen in the last 7 days.
- **Command:** `bun run stats` prints exactly five lines:
  `screen_date: <YYYY-MM-DD of the latest daily close screened, or none>`
  `pairs_screened: <n>`
  `pairs_strong: <n>`
  `setups_last_7_days: <n>`
  `reversion_flagged_vs_random: <a>% vs <b>%` (prints `n/a` until Phase 4).
  It prints the same five lines with zeros, `none` and `n/a` on a fresh clone. Phase 1 builds this command.
- **Threshold:** `setups_last_7_days` is at least 3, read once at the end of each of the 4 weeks.
- **Window:** 4 weeks, starting the day Phase 2 merges (when "strong" quality exists).
- **Wrong if:** fewer than 3 setups in 2 or more of the 4 weeks; or flagged pairs revert no more often than random pairs; or any displayed number disagrees with the reference answers.

## Outcome

- One refresh screens the top ~100 Bybit USDT perpetuals on daily bars and shows every pair with its quality, current z-score, spread RSI, hedge ratio β and half-life.
- The owner filters to the stretched, strong pairs in a few clicks.
- Opening a pair shows its spread z-score history and how every number was calculated, and one click opens the spread on TradingView.
- Every number matches an independent reference calculation, and the screener's flagged pairs can be compared with random pairs.

## Invariants

- **Correct and checkable:** every statistic matches the committed reference answers. Each screen shows its data date and lookback window.
- **No look-ahead:** a value for a given day uses only daily closes up to and including that day.
- **Read only:** uses Bybit's public market data only. No API key, no account, never places or suggests orders.
- **Local only:** runs on the owner's machine, with no login.
- **Honest about gaps:** a coin with too little history, or a fetch that fails, is shown as skipped with the reason, never silently dropped.

## Acceptance

- [ ] One refresh screens the top ~100 Bybit USDT perpetuals with at least 180 days of daily history and lists every pair.
- [ ] Filtering to |z| ≥ 2 and "strong" quality shows only pairs meeting both, sorted by |z|.
- [ ] Every statistic shown (β, test result, p-value, z-score, half-life, spread RSI) matches the reference answers within the stated tolerance.
- [ ] "Open in TradingView" opens the pair's spread with the same β the screener used.
- [ ] `bun run stats` prints all five lines in the stated format.

## Phases

The factory files one phase at a time. Each phase leaves the product working.

### Phase 1: One honest screen of 20 coins

- **Proves:** real Bybit data flows in, the core statistics are correct, and the bet is measured from day one.
- **Outcome:** the owner starts the app, clicks Refresh, and sees every pair of the top 20 Bybit USDT perpetuals (190 pairs) with β, the cointegration test result and the current z-score, sorted by |z|; after a restart the last screen is still there.
- **Acceptance:**
  - [ ] The app starts with one command; clicking Refresh fetches daily closes for the top 20 Bybit USDT perpetuals by 24-hour turnover and shows one row per pair with β, the test statistic, cointegrated yes or no at 5%, and the current z-score, sorted by |z| descending, with the data date shown.
  - [ ] After stopping and restarting the app, the last screen shows without refreshing.
  - [ ] β, the test statistic and the z-score match the committed reference answers within a relative tolerance of 1e-6.
  - [ ] `bun run stats` prints the five lines, with zeros, `none` and `n/a` on a fresh clone.
  - [ ] One command runs every test, and CI runs it on every pull request.
- **Before Phase 2 is filed:** Phase 1 is merged, and on the owner's machine Refresh shows 190 rows dated the latest daily close.

### Phase 2: The real screener

- **Proves:** the screener separates real relationships from chance at full size, and lets the owner find setups in a few clicks.
- **Outcome:** Refresh screens the top 100 coins with at least 180 days of history. Each pair shows a p-value adjusted for testing every pair, its quality (strong, weak or none), half-life and spread RSI, and the owner can filter and sort.
- **Acceptance:**
  - [ ] Coins with less than 180 days of history are listed as skipped, with how many days they have.
  - [ ] Each pair shows its adjusted p-value, half-life in days, spread RSI (14) and quality; all match the reference answers.
  - [ ] "Strong" means significant after adjustment over the full window, still significant at 5% in each half of the window, and a half-life between 1 and 30 days.
  - [ ] Filters for minimum |z|, quality and half-life range, and sorting on any column, narrow the table without a new refresh.
  - [ ] A full refresh of 100 coins finishes within 3 minutes on the owner's machine.
- **Before Phase 3 is filed:** Phase 2 is merged, and filtering the owner's real screen to |z| ≥ 2 and "strong" returns a list (empty is acceptable if `pairs_strong` is above 0). The bet's 4-week window starts this day.

### Phase 3: Pair detail and TradingView

- **Proves:** the owner can confirm a signal by eye before deciding.
- **Outcome:** clicking a pair opens its detail: the spread z-score history with ±2 bands, both coins' prices, and how each number was calculated; one click opens the spread on TradingView.
- **Acceptance:**
  - [ ] The detail view charts the spread z-score over the lookback window with lines at +2, 0 and −2, and its last point equals the table's z-score.
  - [ ] It shows both coins' daily closes over the same window, plus β, the window length, the data date and the method used for each number.
  - [ ] "Open in TradingView" opens a chart of `BYBIT:<A>USDT.P - <β>*BYBIT:<B>USDT.P` with the screener's β.
- **Before Phase 4 is filed:** Phase 3 is merged, and the owner opens one pair on TradingView from the app.

### Phase 4: Does the screener beat chance?

- **Proves:** whether flagged pairs actually revert more often than random pairs.
- **Outcome:** a reversion check replays the last 365 days without look-ahead and reports how often flagged setups reverted (|z| back under 0.5 within 2× their half-life) compared with random pairs that were equally stretched.
- **Acceptance:**
  - [ ] The check runs from one command and uses only data available on each replayed day.
  - [ ] `bun run stats` prints `reversion_flagged_vs_random: <a>% vs <b>%` instead of `n/a`.
  - [ ] Running it twice on the same data gives the same result.
- **Before the release is closed:** Phase 4 is merged, and the owner has read both percentages.

## Non-goals

- Placing, sizing or suggesting trades; the owner trades by hand in the Bybit app.
- Alerts or notifications of any kind (the owner will build their own alert and agent system later).
- Binance or any second exchange.
- Intraday timeframes.
- Liquidity or shortability filters; every Bybit USDT perpetual can be shorted, and the owner's size is small.
- A profit-and-loss backtester, fees or funding-rate modelling.
- Accounts, logins, or use by anyone but the owner.

## Open questions

- [ ] Is Bybit's public market data reachable from Egypt without a VPN? Settled by Phase 1's first refresh on the owner's machine.
- [ ] Confirm: the lookback window is 180 daily closes, and β is estimated once over that window (not rolling). Settled by the owner after Phase 3 shows the charts.
- [ ] Confirm: the adjustment for testing every pair controls the false discovery rate at 5%.
- [ ] Confirm: the "strong" rule in Phase 2 (adjusted significance, both halves significant, half-life 1 to 30 days).
- [ ] Confirm: the spread RSI uses the standard 14-day period.
- [ ] Confirm: "random pairs" in Phase 4 are pairs drawn at random from the same universe that were equally stretched (|z| ≥ 2) on the same day, regardless of quality.
- [ ] Confirm: Phase 1 screens 20 coins to stay small; Phase 2 widens to 100.
