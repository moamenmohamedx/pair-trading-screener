# Pair Screener: the crypto pairs that are really cointegrated and stretched right now

> **Release:** first release · **Kind:** web app · **Owner:** moamenmohamedx

## Problem

A discretionary crypto trader on Bybit who is learning pair trading (long one coin, short another, profit when their spread reverts) has no quick, trustworthy way to see which pairs have a real long-run relationship, and which of those are stretched far enough from it to be worth a look today. Doing it by eye or by correlation is misleading: nearly every coin moves with BTC, and among thousands of pairs hundreds look related by pure chance. The cost is either not trading pairs at all, or trading relationships that were never real or have already broken.

## Evidence

- The owner trades crypto by hand, wants to add pair trading, and has never screened pairs (the owner's own account).
- Testing ~5,000 pairs at a 5% significance level flags ~250 by chance alone (the multiple-comparisons problem; a statistical fact, not a guess).
- Liquidity is not a constraint at the owner's size, hundreds to low thousands of USD per trade (the owner's judgement).
- The owner is not a statistician: every number must be readable in plain English, with the statistics one click away for checking (the owner's own account).
- The owner wants a world-class interface, in the class of a professional trading terminal; Phase 1's plain table was judged "very bad UI" (the owner's own account). `design.md` is the standard.
- Assumption: Bybit's public market data is reachable from Egypt without a VPN, while Binance's likely is not. Validate on Phase 1's first refresh on the owner's machine.
- Assumption: on daily bars, enough crypto pairs are both Strong and stretched to give at least 3 setups a week. Validate by the bet below.
- Assumption: pairs the screener flags revert more often than random pairs do. Validate by Phase 4's reversion check.

## Why build it, and why now

The switch: instead of eyeballing ratio charts on TradingView, the owner gets a ranked list in which every pair was tested honestly, for strength, stability and speed of reversion, summed up as a score out of 10 in plain English, and every number can be checked against a reference answer. TradingView stays in the loop for what the eye is good at: one click opens the pair's spread there. Why now: the owner is learning pair trading and an AI software factory at the same time, and this project gives the factory a real target the owner can judge themselves.

## Users and the job

- **Primary user:** the owner, a solo discretionary crypto trader on Bybit, new to pair trading, trading by hand, not a statistician.
- **Job:** When I want to find a pair trade, I want to see which pairs have a genuine relationship and are currently stretched, in plain words and a score out of 10, so I can check the best few on TradingView and decide whether to trade, without doing the statistics myself.
- **Not for:** other traders, anyone wanting automated execution, intraday or high-frequency traders.

## Plain-English vocabulary

The app shows these names. The statistical name and method are shown on the pair's detail page under "how this was calculated".

| Shown as | Means | Statistical name |
|---|---|---|
| **Stretch** | How far apart the pair is right now compared with its normal gap. 2 or more (either sign) means unusually far. | Spread z-score |
| **Hedge ratio** | For every 1 coin of A, about this many coins of B. | β (OLS hedge ratio) |
| **Days to half-close** | The usual number of days for the gap to close halfway. | Half-life of mean reversion |
| **Relationship score** | 0–10: how real, lasting and useful the relationship is (see below). | Composite of the four checks below |
| **Label** | Strong, Moderate or Weak, read off the score. | — |

## Relationship score (0–10)

Every pair gets a score made of four checks. The table shows the points each check earned, so the owner sees why.

| Check (plain English) | Points | Rule |
|---|---|---|
| **Is the link real, or luck?** It still passes after allowing for every pair we tested. | 0, 2 or 4 | 4 if the adjusted p-value (false discovery rate, Benjamini–Hochberg, across all pairs in the screen) is below 0.05; 2 if only the raw p-value is below 0.05; else 0. |
| **Has it held the whole time?** It worked in both the first and second half of the window. | 0–2 | 1 point for each half of the window whose raw cointegration p-value is below 0.05. |
| **Does the gap close at a useful speed?** | 0–2 | 2 if the half-life is 3 to 20 days; 1 if it is 1 to 30 days but outside 3 to 20; 0 otherwise, or if the spread does not revert. |
| **Is the hedge ratio steady?** | 0–2 | 1 point for each half of the window whose β is within 25% of the full-window β (same sign). |

**Labels come from the score:**

- **Strong:** score 8 to 10 **and** 4 points on "is the link real". A real, steady relationship.
- **Moderate:** score 5 to 7, or 8 or more without the 4 "real" points. Worth watching.
- **Weak:** score 0 to 4. Probably chance.

The rules above are fixed and checked against the reference answers like every other number. Changing a cut-off is a PRD change the owner approves.

## What the owner sees: only cointegrated pairs

- The owner only cares about pairs with a real relationship. The screen lists **only cointegrated pairs**: pairs whose adjusted p-value (Benjamini–Hochberg, across every pair tested) is below 0.05, which are exactly the pairs with 4 points on "is the link real".
- Every pair is still tested and stored. The adjustment needs all of them, and so does Phase 4's comparison with random pairs. Non-cointegrated pairs are never shown in the table.
- The screen says how many pairs were tested and how many are shown ("148,785 pairs tested · 1,204 cointegrated"), so nothing is silently dropped.

## The bet

- **Hypothesis:** If we ship the screener, the owner will find at least 3 statistically sound setups every week without doing the statistics themselves, because it tests every pair honestly and surfaces only the Strong, stretched ones.
- **Signal:** the number of distinct pairs that were a setup (|stretch| ≥ 2 and label Strong) on any screen in the last 7 days.
- **Command:** `bun run stats` prints exactly five lines:
  `screen_date: <YYYY-MM-DD of the latest daily close screened, or none>`
  `pairs_screened: <n>`
  `pairs_strong: <n pairs labelled Strong on the latest screen>`
  `setups_last_7_days: <n>`
  `reversion_flagged_vs_random: <a>% vs <b>%` (prints `n/a` until Phase 4).
  It prints the same five lines with zeros, `none` and `n/a` on a fresh clone. Phase 1 builds this command.
- **Threshold:** `setups_last_7_days` is at least 3, read once at the end of each of the 4 weeks.
- **Window:** 4 weeks, starting the day Phase 2 merges (when the score and labels exist).
- **Wrong if:** fewer than 3 setups in 2 or more of the 4 weeks; or flagged pairs revert no more often than random pairs; or any displayed number disagrees with the reference answers.

## Outcome

- One refresh screens every crypto Bybit USDT perpetual with at least 180 days of daily history (crypto only: tokenized stocks, ETFs, commodities and forex perpetuals are excluded) and shows every cointegrated pair with its relationship score and label, stretch, hedge ratio and days to half-close, all in plain English.
- The owner filters to the stretched, Strong pairs in one click ("Setups") or with filters for stretch, score, label, days to half-close and coin.
- Opening a pair shows a one-sentence plain-English summary, its stretch history and how every number was calculated, and one click opens the spread on TradingView.
- Every number matches an independent reference calculation, and the screener's flagged pairs can be compared with random pairs.

## Invariants

- **Correct and checkable:** every statistic and every score point matches the committed reference answers. Each screen shows its data date and lookback window.
- **No look-ahead:** a value for a given day uses only daily closes up to and including that day.
- **Read only:** uses Bybit's public market data only. No API key, no account, never places or suggests orders. Plain-English text describes the situation ("ETH is unusually expensive against BTC"); it never says buy, sell, long or short.
- **Local only:** runs on the owner's machine, with no login.
- **Honest about gaps:** a coin with too little history, or a fetch that fails, is shown as skipped with the reason, never silently dropped.

## Acceptance

- [ ] One refresh screens every crypto Bybit USDT perpetual with at least 180 days of daily history and lists every cointegrated pair; non-cointegrated pairs are tested but not shown.
- [ ] The "Setups" preset (|stretch| ≥ 2 and label Strong) shows only pairs meeting both, sorted by |stretch|.
- [ ] Every statistic shown (hedge ratio, test result, p-values, stretch, days to half-close) and every score point matches the reference answers within the stated tolerance.
- [ ] Every column uses the plain-English names above, with the statistical name on the detail page.
- [ ] "Open in TradingView" opens the pair's spread with the same hedge ratio the screener used.
- [ ] `bun run stats` prints all five lines in the stated format.

## Phases

The factory files one phase at a time. Each phase leaves the product working.

### Phase 1: One honest screen of 20 coins

- **Proves:** real Bybit data flows in, the core statistics are correct, the owner can read the table in plain English, and the bet is measured from day one.
- **Outcome:** the owner starts the app, clicks Refresh, and sees every pair of the top 20 Bybit USDT perpetuals (190 pairs) with hedge ratio, whether the pair is cointegrated, and the current stretch, sorted by |stretch|; they can filter by minimum stretch and by coin; after a restart the last screen is still there.
- **Acceptance:**
  - [ ] The app starts with one command; clicking Refresh fetches daily closes for the top 20 Bybit USDT perpetuals by 24-hour turnover and shows one row per pair with hedge ratio (β), the test statistic, cointegrated yes or no at 5%, and the current stretch (z-score), sorted by |stretch| descending, with the data date and the lookback window shown.
  - [ ] Columns use the plain-English names (Stretch, Hedge ratio, Cointegrated), each with a one-line hover explanation.
  - [ ] A minimum-|stretch| filter and a coin search narrow the table without a new refresh.
  - [ ] After stopping and restarting the app, the last screen shows without refreshing.
  - [ ] β, the test statistic and the z-score match the committed reference answers within a relative tolerance of 1e-6.
  - [ ] `bun run stats` prints the five lines, with zeros, `none` and `n/a` on a fresh clone.
  - [ ] One command runs every test, and CI runs it on every pull request.
- **Before Phase 2 is filed:** Phase 1 is merged, and on the owner's machine Refresh shows 190 rows dated the latest daily close.

### Phase 2: The real screener, scored out of 10

- **Proves:** the screener separates real relationships from chance at full size, explains each pair with a score out of 10, and lets the owner find setups in one click.
- **Outcome:** Refresh screens the top 100 coins with at least 180 days of history. Each pair shows its relationship score (0–10) with the points from each of the four checks, its label (Strong, Moderate, Weak), its adjusted p-value and its days to half-close, and the owner can filter and sort.
- **Acceptance:**
  - [ ] Coins with less than 180 days of history are listed as skipped, with how many days they have.
  - [ ] Each pair shows its relationship score, the points from each check, its label, adjusted p-value and days to half-close; all match the reference answers.
  - [ ] Score and label follow the rules in "Relationship score" exactly.
  - [ ] Filters for minimum |stretch|, minimum score, label, days-to-half-close range and coin, and sorting on any column, narrow the table without a new refresh.
  - [ ] A "Setups" button applies |stretch| ≥ 2 and label Strong in one click.
  - [ ] A full refresh of 100 coins finishes within 3 minutes on the owner's machine.
- **Before Phase 2b is filed:** Phase 2 is merged, and pressing "Setups" on the owner's real screen returns a list (empty is acceptable if `pairs_strong` is above 0). The bet's 4-week window starts this day.

### Phase 2b: Every coin, only the real pairs

- **Proves:** the screener covers the whole Bybit market and shows the owner only what matters.
- **Outcome:** Refresh screens every crypto Bybit USDT perpetual that is trading and has at least 180 days of daily history, not just the top 100. Tokenized stocks, ETFs, commodities and forex perpetuals are excluded (owner decision, 6 Dec 2026). The table lists only cointegrated pairs, as defined in "What the owner sees".
- **Acceptance:**
  - [ ] The universe is every crypto Bybit USDT linear perpetual with status Trading; non-crypto instruments (stocks, ETFs, commodities, forex) are excluded and not counted as skipped. Coins with fewer than 180 daily closes are listed as skipped with how many days they have; a failed fetch is listed as skipped with its reason.
  - [ ] Every pair of the eligible coins is tested and stored, and the Benjamini–Hochberg adjustment runs across all of them.
  - [ ] The table lists only pairs with adjusted p-value below 0.05; the screen shows "<n> pairs tested · <m> cointegrated".
  - [ ] All existing filters, sorting and the Setups button work on the cointegrated pairs without a new refresh.
  - [ ] The first full refresh of every coin finishes within 10 minutes on the owner's machine, and a refresh the next day, which fetches only the new day's closes, finishes within 3 minutes. Refresh shows its progress while it runs.
  - [ ] Bybit's public rate limits are respected; a rate-limited request is retried, not counted as a failure.
  - [ ] Every reference-answer test still passes, and the adjustment is checked against the reference answers on a fixed set of at least 1,000 pairs.
- **Before Phase 2c is filed:** Phase 2b is merged, and a full refresh on the owner's machine lists only cointegrated pairs from every eligible coin.

### Phase 2c: A world-class interface

- **Proves:** the screener feels like a professional trading terminal: the owner sees today's answer at a glance, and every later screen is built on one design system.
- **Outcome:** the screener is rebuilt to `design.md`. A top bar shows the data date and live refresh progress. A summary strip shows setups, Strong pairs, cointegrated pairs out of pairs tested, and skipped coins. A filter bar has the Setups toggle and removable filter chips. The table is dark, dense and virtualised, with score bars, label pills, coloured stretch with ▲/▼, plain-English hover cards and full keyboard control. Every state (first run, refreshing, failed, empty, no setups, skipped) is designed.
- **Acceptance:**
  - [ ] The interface uses only the tokens, type and spacing in `design.md`, defined once as Tailwind v4 theme variables; no inline `style=` except computed widths.
  - [ ] The layout matches `design.md` at 1280 × 800 and 1920 × 1080: top bar, summary strip, filter bar, then the table filling the rest, with a sticky header.
  - [ ] Every column follows the "The table" rules: Score as number plus 10-segment bar, Label as pill, Stretch signed and coloured with ▲/▼ and an inline bar, numbers right-aligned and never in scientific notation.
  - [ ] The keyboard paths in `design.md` work (`↑`/`↓`, `Enter`, `/`, `S`, `Esc`, Tab with a visible focus ring).
  - [ ] Each state in `design.md` (first run, refreshing, refresh failed, no rows after filtering, no setups today, skipped coins) is shown as designed, with no browser alerts.
  - [ ] With 10,000 rows loaded, search, the Setups toggle and sorting each update the table within 50 ms.
  - [ ] Every text and background pair in use meets WCAG AA contrast.
  - [ ] No statistic, score or filter result changes: every existing test, including the reference-answer tests, still passes.
- **Before Phase 3 is filed:** Phase 2c is merged, and the owner has opened the new screen and accepted the look.

### Phase 3: Pair detail and TradingView

- **Proves:** the owner can understand and confirm a signal by eye before deciding.
- **Outcome:** built to `design.md`, clicking a pair opens its detail: a one-sentence plain-English summary, the stretch history with ±2 bands, both coins' prices, the score breakdown, and how each number was calculated; one click opens the spread on TradingView.
- **Acceptance:**
  - [ ] The detail view opens with one plain-English sentence built from the pair's numbers, for example: "BTC and ETH have moved together over the last 180 days (score 8/10, Strong). Right now ETH is unusually expensive against BTC (stretch +2.4). Gaps like this have usually closed halfway in about 9 days." It never says buy, sell, long or short.
  - [ ] It charts the stretch over the lookback window with lines at +2, 0 and −2, and its last point equals the table's stretch.
  - [ ] It shows both coins' daily closes over the same window, the four score checks with their points in plain English, plus hedge ratio, window length, data date and, under "how this was calculated", the statistical name and method for each number.
  - [ ] "Open in TradingView" opens a chart of `BYBIT:<A>USDT.P - <β>*BYBIT:<B>USDT.P` with the screener's β.
- **Before Phase 4 is filed:** Phase 3 is merged, and the owner opens one pair on TradingView from the app.

### Phase 4: Does the screener beat chance?

- **Proves:** whether flagged pairs actually revert more often than random pairs.
- **Outcome:** a reversion check replays the last 365 days without look-ahead and reports how often flagged setups reverted (|stretch| back under 0.5 within 2× their days to half-close) compared with random pairs that were equally stretched.
- **Acceptance:**
  - [ ] The check runs from one command and uses only data available on each replayed day.
  - [ ] `bun run stats` prints `reversion_flagged_vs_random: <a>% vs <b>%` instead of `n/a`.
  - [ ] Running it twice on the same data gives the same result.
- **Before the release is closed:** Phase 4 is merged, and the owner has read both percentages.

## Non-goals

- Placing, sizing or suggesting trades; the owner trades by hand in the Bybit app.
- Spread RSI or any other momentum indicator (dropped for this release by the owner).
- Alerts or notifications of any kind (the owner will build their own alert and agent system later).
- Binance or any second exchange.
- Intraday timeframes.
- Showing non-cointegrated pairs; they are tested but never listed.
- Non-crypto perpetuals (tokenized stocks, ETFs, commodities, forex); the screener is crypto only.
- Liquidity or shortability filters; every Bybit USDT perpetual can be shorted, and the owner's size is small.
- A profit-and-loss backtester, fees or funding-rate modelling.
- Accounts, logins, or use by anyone but the owner.

## Open questions

- [ ] Is Bybit's public market data reachable from Egypt without a VPN? Settled by Phase 1's first refresh on the owner's machine.
- [ ] Confirm: the lookback window is 180 daily closes, and β is estimated once over that window (not rolling). Settled by the owner after Phase 3 shows the charts.
- [ ] Confirm: the adjustment for testing every pair controls the false discovery rate at 5% (Benjamini–Hochberg).
- [x] Score out of 10 alongside labels, labels read off the score, Strong = 8 or more with the 4 "real" points. Confirmed by the owner.
- [ ] Tune after the first weeks of real screens: the score's cut-offs (3–20 and 1–30 days, 25% β drift). Changing them is a PRD change the owner approves.
- [ ] Confirm: "random pairs" in Phase 4 are pairs drawn at random from the same universe that were equally stretched (|stretch| ≥ 2) on the same day, regardless of score.
- [x] Phase 1 screens 20 coins and Phase 2 100; Phase 2b widens to every eligible coin and shows only cointegrated pairs. Decided by the owner on 6 Dec 2026.
