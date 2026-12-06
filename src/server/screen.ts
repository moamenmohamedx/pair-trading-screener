// Runs a screen: universe -> closes -> every pair through src/stats/ -> stored results.
//
// No look-ahead: a screen is "as of" its data date, the latest fully closed daily candle at
// the time it runs. A candle that has not closed yet is never stored, and every close the
// statistics see is read from the candles table up to and including the data date.
import type { Database } from "bun:sqlite";
import { benjaminiHochberg } from "../stats/fdr";
import { analysePair } from "../stats/pair";
import { isSetup, relationshipScore, type Half, type Label, type Score } from "../stats/score";
import type { MarketData } from "./bybit";
import { recordEvent } from "./db";

export const SCREEN_SIZE = 100;
export const LOOKBACK = 180;

export interface PairRow {
  /** The alphabetically first symbol, so a pair is the same row across screens. Spread = A - beta * B. */
  symbolA: string;
  symbolB: string;
  alpha: number;
  beta: number;
  stat: number;
  pValue: number;
  /** Benjamini-Hochberg across every pair in the screen. */
  pAdjusted: number;
  cointegrated: boolean;
  stretch: number;
  usedLag: number;
  /** Days to half-close; null when the spread does not revert. */
  halfLife: number | null;
  /** The first and second half of the window, each tested on its own. */
  halves: [Half, Half];
  score: Score;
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
  const lastStored = db.query("SELECT max(day) AS day FROM candles WHERE symbol = ?");
  const readCloses = db.query("SELECT close FROM candles WHERE symbol = ? AND day BETWEEN ? AND ? ORDER BY day");

  const closes = new Map<string, number[]>();
  const skipped: Skipped[] = [];
  for (const symbol of universe.data) {
    if (closes.size === size) break;
    // Stored closes are reused: fetch only the days after the last one stored, within the window.
    const { day: last } = lastStored.get(symbol) as { day: string | null };
    if (last === null || last < dataDate) {
      const next = last === null ? firstDay : utcDay(Date.parse(last) + DAY_MS);
      const fetched = await market.dailyCloses(symbol, next > firstDay ? next : firstDay);
      if (!fetched.ok) {
        skipped.push({ symbol, reason: `fetch failed: ${fetched.reason}` });
        continue;
      }
      db.transaction(() => {
        for (const c of fetched.data) if (c.day <= dataDate) addCandle.run(symbol, c.day, c.close);
      })();
    }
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
  const analysed = [];
  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      const pair = analysePair(closes.get(symbols[i]!)!, closes.get(symbols[j]!)!);
      analysed.push({ symbolA: symbols[i]!, symbolB: symbols[j]!, ...pair });
    }
  }
  // The adjusted p-value, and so the score, depend on every pair in the screen.
  const adjusted = benjaminiHochberg(analysed.map((p) => p.pValue));
  const pairs: PairRow[] = analysed.map((p, k) => {
    const pAdjusted = adjusted[k]!;
    return {
      symbolA: p.symbolA,
      symbolB: p.symbolB,
      alpha: p.alpha,
      beta: p.beta,
      stat: p.stat,
      pValue: p.pValue,
      pAdjusted,
      cointegrated: p.cointegrated,
      stretch: p.stretch,
      usedLag: p.usedLag,
      halfLife: p.halfLife,
      halves: p.halves,
      score: relationshipScore({ ...p, pAdjusted }),
    };
  });

  saveScreen(db, { dataDate, lookback, universe: symbols, skipped, createdAt: now.toISOString(), pairs });
  try {
    recordEvent(db, "screen_completed", now);
  } catch (err) {
    console.error("screen saved, but recording screen_completed failed:", err);
  }
  return { ok: true, screen: latestScreen(db)! };
}

/** Saves a screen, replacing any earlier screen for the same data date. */
export function saveScreen(db: Database, screen: Screen): void {
  const insertPair = db.query(
    `INSERT INTO pair_results (screen_id, symbol_a, symbol_b, alpha, beta, adf_stat, p_value, cointegrated, z_score, used_lag,
       p_value_adj, half_life, h1_p_value, h1_beta, h2_p_value, h2_beta,
       score_real, score_held, score_speed, score_steady, score, label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      const [h1, h2] = p.halves;
      const s = p.score;
      insertPair.run(
        id, p.symbolA, p.symbolB, p.alpha, p.beta, p.stat, p.pValue, p.cointegrated ? 1 : 0, p.stretch, p.usedLag,
        p.pAdjusted, p.halfLife, h1.pValue, h1.beta, h2.pValue, h2.beta,
        s.real, s.held, s.speed, s.steady, s.total, s.label,
      );
    }
  })();
}

interface ScreenRow {
  id: number;
  data_date: string;
  lookback: number;
  universe: string;
  skipped: string;
  created_at: string;
}

// Only screens with scores count: a Phase 1 screen stored before scores existed reads as no screen.
const SCORED = "id IN (SELECT screen_id FROM pair_results WHERE score IS NOT NULL)";

/** The scored screen with the latest data date, or null before the first refresh. */
export function latestScreen(db: Database): Screen | null {
  const row = db.query(`SELECT * FROM screens WHERE ${SCORED} ORDER BY data_date DESC LIMIT 1`).get() as ScreenRow | null;
  return row && readScreen(db, row);
}

/** Distinct pairs that were a setup on any screen of the `days` data dates ending on today's. */
export function setupsInLastDays(db: Database, now: Date, days = 7): number {
  const since = utcDay(Date.parse(dataDateAt(now)) - (days - 1) * DAY_MS);
  const rows = db.query(`SELECT * FROM screens WHERE ${SCORED} AND data_date >= ?`).all(since) as ScreenRow[];
  const setups = new Set<string>();
  for (const row of rows) {
    for (const p of readScreen(db, row).pairs) {
      if (isSetup({ stretch: p.stretch, label: p.score.label })) setups.add(`${p.symbolA}/${p.symbolB}`);
    }
  }
  return setups.size;
}

function readScreen(db: Database, row: ScreenRow): Screen {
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
      p_value_adj: number;
      half_life: number | null;
      h1_p_value: number;
      h1_beta: number;
      h2_p_value: number;
      h2_beta: number;
      score_real: number;
      score_held: number;
      score_speed: number;
      score_steady: number;
      score: number;
      label: Label;
    }[]
  ).map(
    (p): PairRow => ({
      symbolA: p.symbol_a,
      symbolB: p.symbol_b,
      alpha: p.alpha,
      beta: p.beta,
      stat: p.adf_stat,
      pValue: p.p_value,
      pAdjusted: p.p_value_adj,
      cointegrated: p.cointegrated === 1,
      stretch: p.z_score,
      usedLag: p.used_lag,
      halfLife: p.half_life,
      halves: [
        { pValue: p.h1_p_value, beta: p.h1_beta },
        { pValue: p.h2_p_value, beta: p.h2_beta },
      ],
      score: {
        real: p.score_real,
        held: p.score_held,
        speed: p.score_speed,
        steady: p.score_steady,
        total: p.score,
        label: p.label,
      },
    }),
  );
  return {
    dataDate: row.data_date,
    lookback: row.lookback,
    universe: JSON.parse(row.universe) as string[],
    skipped: JSON.parse(row.skipped) as Skipped[],
    createdAt: row.created_at,
    pairs,
  };
}
