// Runs a screen: universe -> closes -> every pair through src/stats/ -> stored results.
//
// No look-ahead: a screen is "as of" its data date, the latest fully closed daily candle at
// the time it runs. A candle that has not closed yet is never stored, and every close the
// statistics see is read from the candles table up to and including the data date.
import type { Database } from "bun:sqlite";
import { engleGranger } from "../stats/cointegration";
import { stretch } from "../stats/zscore";
import type { MarketData } from "./bybit";
import { recordEvent } from "./db";

export const SCREEN_SIZE = 20;
export const LOOKBACK = 180;

export interface PairRow {
  /** The alphabetically first symbol, so a pair is the same row across screens. Spread = A - beta * B. */
  symbolA: string;
  symbolB: string;
  alpha: number;
  beta: number;
  stat: number;
  pValue: number;
  cointegrated: boolean;
  stretch: number;
  usedLag: number;
}

export interface Skipped {
  symbol: string;
  reason: string;
}

export interface Screen {
  /** UTC date of the latest daily close used, YYYY-MM-DD. */
  dataDate: string;
  lookback: number;
  universe: string[];
  skipped: Skipped[];
  createdAt: string;
  /** Sorted by |stretch|, largest first. */
  pairs: PairRow[];
}

const DAY_MS = 86_400_000;
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The latest fully closed daily candle at `now`: a candle for day D closes at D+1 00:00 UTC. */
export function dataDateAt(now: Date): string {
  return utcDay(now.getTime() - DAY_MS);
}

export async function runScreen(
  db: Database,
  market: MarketData,
  now: Date,
  { size = SCREEN_SIZE, lookback = LOOKBACK } = {},
): Promise<{ ok: true; screen: Screen } | { ok: false; reason: string }> {
  const dataDate = dataDateAt(now);
  const firstDay = utcDay(Date.parse(dataDate) - (lookback - 1) * DAY_MS);

  const universe = await market.universe();
  if (!universe.ok) return universe;

  const addCandle = db.query("INSERT OR IGNORE INTO candles (symbol, day, close) VALUES (?, ?, ?)");
  const readCloses = db.query("SELECT close FROM candles WHERE symbol = ? AND day BETWEEN ? AND ? ORDER BY day");

  const closes = new Map<string, number[]>();
  const skipped: Skipped[] = [];
  for (const symbol of universe.data) {
    if (closes.size === size) break;
    const fetched = await market.dailyCloses(symbol);
    if (!fetched.ok) {
      skipped.push({ symbol, reason: `fetch failed: ${fetched.reason}` });
      continue;
    }
    db.transaction(() => {
      for (const c of fetched.data) if (c.day <= dataDate) addCandle.run(symbol, c.day, c.close);
    })();
    const window = (readCloses.all(symbol, firstDay, dataDate) as { close: number }[]).map((r) => r.close);
    if (window.length < lookback) {
      skipped.push({ symbol, reason: `only ${window.length} of ${lookback} daily closes up to ${dataDate}` });
      continue;
    }
    closes.set(symbol, window);
  }
  // A screen is always `size` coins. A short one (a connection that dropped mid-walk) is a
  // failed refresh, not a screen: saving it would replace the last good screen for this date.
  if (closes.size < size) {
    const last = skipped[skipped.length - 1];
    const why = last ? `; last skipped: ${last.symbol} (${last.reason})` : "";
    return { ok: false, reason: `only ${closes.size} of ${size} coins could be screened${why}` };
  }

  const symbols = [...closes.keys()].sort();
  const pairs: PairRow[] = [];
  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      const a = closes.get(symbols[i]!)!;
      const b = closes.get(symbols[j]!)!;
      const eg = engleGranger(a, b);
      pairs.push({
        symbolA: symbols[i]!,
        symbolB: symbols[j]!,
        alpha: eg.alpha,
        beta: eg.beta,
        stat: eg.stat,
        pValue: eg.pValue,
        cointegrated: eg.cointegrated,
        stretch: stretch(a, b, eg.beta),
        usedLag: eg.usedLag,
      });
    }
  }

  saveScreen(db, { dataDate, lookback, universe: symbols, skipped, createdAt: now.toISOString(), pairs });
  try {
    recordEvent(db, "screen_completed", now);
  } catch (err) {
    console.error("screen saved, but recording screen_completed failed:", err);
  }
  return { ok: true, screen: latestScreen(db)! };
}

/** Saves a screen, replacing any earlier screen for the same data date. */
function saveScreen(db: Database, screen: Screen): void {
  const insertPair = db.query(
    `INSERT INTO pair_results (screen_id, symbol_a, symbol_b, alpha, beta, adf_stat, p_value, cointegrated, z_score, used_lag)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  db.transaction(() => {
    db.query("DELETE FROM pair_results WHERE screen_id IN (SELECT id FROM screens WHERE data_date = ?)").run(screen.dataDate);
    db.query("DELETE FROM screens WHERE data_date = ?").run(screen.dataDate);
    const { id } = db
      .query("INSERT INTO screens (data_date, lookback, universe, skipped, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id")
      .get(screen.dataDate, screen.lookback, JSON.stringify(screen.universe), JSON.stringify(screen.skipped), screen.createdAt) as {
      id: number;
    };
    for (const p of screen.pairs) {
      insertPair.run(id, p.symbolA, p.symbolB, p.alpha, p.beta, p.stat, p.pValue, p.cointegrated ? 1 : 0, p.stretch, p.usedLag);
    }
  })();
}

/** The screen with the latest data date, or null before the first refresh. */
export function latestScreen(db: Database): Screen | null {
  const row = db.query("SELECT * FROM screens ORDER BY data_date DESC LIMIT 1").get() as {
    id: number;
    data_date: string;
    lookback: number;
    universe: string;
    skipped: string;
    created_at: string;
  } | null;
  if (!row) return null;
  const pairs = (
    db
      .query("SELECT * FROM pair_results WHERE screen_id = ? ORDER BY abs(z_score) DESC, symbol_a, symbol_b")
      .all(row.id) as {
      symbol_a: string;
      symbol_b: string;
      alpha: number;
      beta: number;
      adf_stat: number;
      p_value: number;
      cointegrated: number;
      z_score: number;
      used_lag: number;
    }[]
  ).map((p) => ({
    symbolA: p.symbol_a,
    symbolB: p.symbol_b,
    alpha: p.alpha,
    beta: p.beta,
    stat: p.adf_stat,
    pValue: p.p_value,
    cointegrated: p.cointegrated === 1,
    stretch: p.z_score,
    usedLag: p.used_lag,
  }));
  return {
    dataDate: row.data_date,
    lookback: row.lookback,
    universe: JSON.parse(row.universe) as string[],
    skipped: JSON.parse(row.skipped) as Skipped[],
    createdAt: row.created_at,
    pairs,
  };
}
