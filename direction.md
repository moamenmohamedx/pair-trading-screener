# Direction

Pair Screener is a local web app that shows one trader which Bybit crypto pairs are genuinely cointegrated on daily bars and how stretched their spread is right now.

## It is
- A screener: every pair of the crypto Bybit USDT perpetuals with 180 days of closes, tested on daily closes, with the cointegrated ones ranked.
- Statistics the owner can trust: β, cointegration test and p-value, z-score, half-life and a relationship score out of 10 with a Strong, Moderate or Weak label, each matching a reference answer and shown in plain English (see the vocabulary in `PRD.md`).
- A world-class interface: a professional trading terminal, dark, dense, calm and fast, built and reviewed against `design.md`.
- A bridge to the eye: a pair detail view and one click to the spread on TradingView.
- An honest scorecard: `bun run stats` and the reversion check say whether the screener beats chance.

## It is not
- A trading bot: it never places, sizes or suggests orders.
- An alert system: no notifications, emails or messages.
- Multi-exchange: Bybit only, no Binance.
- Beyond crypto: Bybit's tokenized stock, ETF, commodity and forex perpetuals are left out (owner decision, 6 Dec 2026).
- Intraday: daily bars only.
- A profit-and-loss backtester: no fees, funding or position sizing.
- A product for other users: no accounts, no logins, no hosting.

## Principles
- Correct beats fast: a number that can't be checked against a reference answer doesn't ship.
- No look-ahead, ever: a value for a day uses only data up to that day.
- Show the method: every screen shows its data date and window, so a number can be reproduced.
- Skipped is visible: a coin or pair left out says why.

## Current release
See `PRD.md`.
