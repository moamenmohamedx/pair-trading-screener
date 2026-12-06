# Architecture

## Stack
- Bun (runtime, package manager, test runner), TypeScript strict, React + Vite for the UI (Tailwind CSS v4, shadcn/ui on Radix, TanStack Table and Virtual, lucide-react, TradingView lightweight-charts; see `design.md`), Hono on Bun for the API, SQLite through `bun:sqlite`.
- Why: the bootcamp's supported stack, with the same commands on Windows, macOS and Linux. The kit's `stack/` scaffold is copied in before the factory starts, so no phase scaffolds.
- Statistics are written in TypeScript and proven against reference answers generated once with Python's statsmodels (see "Correctness"). Python is never needed to run, test or build the app.

## How it runs
- Install: `bun install`
- Develop: `bun run dev` (Vite dev server for the UI, API server beside it)
- Start (production mode): `bun run start`, one Bun process serving the API and the built UI, reading the port from `PORT` (default 3000)
- Health: `GET /health` answers `200 ok` once the app is ready
- Test everything: `bun run check` (`tsc --noEmit`, then `bun test`). CI runs exactly this.
- The bet's command: `bun run stats`
- Regenerate reference answers (only when a statistic's definition changes): `uv run --with statsmodels --with numpy --with pandas python reference/generate.py`

## Shape
- Browser UI -> HTTP API under `/api` -> one SQLite file. Only the server talks to Bybit.
- `src/server/app.ts`: the API: refresh a screen (one at a time) and read its progress while it runs, read the latest screen, read one pair's detail, plus `/health`.
- `src/server/db.ts`: the SQLite file and its tables (schema changes are additive), and `EVENT_TYPES`.
- `src/server/main.ts`: production entry; `PORT`, `DATA_DIR` (default `data/`).
- `src/server/bybit.ts`: the Bybit market-data client (public v5 market endpoints: linear instruments-info for the universe, daily klines for closes). The universe is every trading USDT perpetual on crypto (owner decision, 6 Dec 2026: Bybit's tokenized stock, ETF, commodity and forex perpetuals are left out by their `symbolType`, and are not counted as skipped coins), in alphabetical order. Request starts are spaced 25 ms apart across the client (at most 40 a second; Bybit allows 120). A rate-limited answer (HTTP 429 or retCode 10006) is waited out and retried, and is not a failure; a network error, timeout or 5xx is tried 3 times. It returns data or a typed failure, never throws into a route; a failure marked `down` means Bybit as a whole could not be reached or refused access.
- `src/stats/`: pure statistics functions, with no I/O: OLS hedge ratio, ADF and the Engle-Granger cointegration test, p-values, multiple-testing adjustment (Benjamini–Hochberg, `fdr.ts`), z-score, half-life (`halflife.ts`), the relationship score with its label and the setup rule (`score.ts`), and one pair through all of them (`pair.ts`). One module per concept, each with its own test against the reference answers.
- `src/server/screen.ts`: runs a screen: universe -> closes (stored ones reused, only missing days fetched, 8 coins at a time) -> every pair through `src/stats/` -> the adjusted p-value and score across all pairs -> stored results, reporting its progress as it goes. Every pair is stored; a screen read back holds only the cointegrated pairs and the count of pairs tested.
- `src/server/pairs.ts` and `pairs-worker.ts`: every pair through `analysePair`, shared out across Bun Workers (about 149,000 pairs at about 1.3 ms each is over three minutes on one thread).
- `src/web/`: the React UI, built to `design.md`. `App.tsx` holds the screen's state and wiring (loading, refreshing, watching another tab's refresh); `components/` the top bar, summary strip, filter bar, table and states, with the Radix primitives themed in `components/ui/`; `columns.tsx` every column (name, hover card, cell); `index.css` the design tokens, defined once as Tailwind `@theme` variables. The rules are pure modules with their own tests: `filter.ts` (filters, sorting, Setups, chips), `format.ts` (every number and sentence on screen), `summary.ts` (the summary counts), `keys.ts` (the keyboard). TanStack Table runs in manual mode: `filter.ts` alone filters and sorts. The pair detail view arrives in Phase 3.
- `src/server/day.ts`: the data date rule (the latest closed UTC daily candle), free of imports so the UI can tell when a screen is stale.
- `reference/`: `generate.py` and the JSON reference answers it writes (`cases.json`), which are committed, plus `answers.ts`, which loads them and holds the tolerance for the tests. Fixed input series live in the JSON too.
- `scripts/stats.ts`: the bet's command; prints the same five lines with an empty database. `scripts/dev.ts`: the dev servers. `scripts/ui-fixture.ts <dir> [rows]`: writes a synthetic screen (10,000 cointegrated pairs by default) into a scratch data directory, to try the table at size with `DATA_DIR=<dir> bun run dev`.
- Tests are `*.test.ts` beside the code, run by `bun test`.
- Data lives in one SQLite file under `data/`, created on first start, never committed.

## Data
- **Candle:** symbol, day (UTC date of the daily close), close. Fetched once and reused; a refresh only adds missing days.
- **Screen:** one per data date: the date, the lookback window, the universe used and the coins skipped (with the reason). A second refresh on the same data date replaces it. Its pairs are every pair of its universe; the API sends only the cointegrated ones (4 points on "is the link real") and how many were tested.
- **Pair result:** belongs to a screen, one for every pair tested, cointegrated or not; the two symbols, β, test statistic, p-value (raw and adjusted), cointegrated flag, z-score, half-life, the first- and second-half p-values and β, the relationship score with the points of each of its four checks, and the label (Strong, Moderate, Weak).
- **Event:** typed and timestamped (`EVENT_TYPES`), starting with `screen_completed`.
- **Reversion check (Phase 4):** when it ran, its window, and the flagged and random reversion rates.

## Correctness
- The reference answers come from statsmodels: `OLS` for β (A regressed on B, with a constant), `coint` (Engle-Granger, constant, no trend) for the test statistic and p-value, and the same z-score, half-life and relationship-score rules (from `PRD.md`) written out in `generate.py`.
- Each definition is written once, in words, at the top of its `src/stats/` module and in `generate.py`, and both must agree.
- Tolerance: a relative difference of 1e-6, or an absolute difference of 1e-9 near zero.
- P-values use MacKinnon's response-surface formula, the one `coint` itself uses (decided in Phase 1), so no p-value table is kept.
- The day: the UTC daily close, matching Bybit's daily candle. The bar still forming is never used.

## Boundaries
- No secrets: Bybit's public market data needs no key. There is no `.env` beyond `PORT` and `DATA_DIR`.
- Bybit down or blocked: the refresh reports the failure in the UI and keeps showing the last screen with its date. Bybit is down for a refresh when a request fails 3 times (network error, timeout or 5xx), answers HTTP 403 (Bybit's ban for too many requests, or a blocked region; never retried, because retrying extends the ban), or stays rate-limited for 2 minutes. Such a refresh stops, saves no screen and keeps the closes stored so far. A failure for one coin (Bybit refuses that symbol, or sends an unreadable candle) skips only that coin, with its reason. Requests to Bybit time out after 10 seconds each and respect Bybit's rate limits; the server itself has no idle timeout, because a refresh takes longer than Bun's default 10 seconds.
- Tests never call Bybit: the client is replaced with a fake that serves fixed closes.
- Local only: the server binds to `127.0.0.1`; no auth, because it is single user on localhost.

## Decisions deferred
- Rolling versus fixed β: fixed over the window for now. Revisit once the owner has compared both on the Phase 3 charts.
- Reversion-check run time: it's a separate command if it's too slow to run inside a refresh. Decided in Phase 4.
