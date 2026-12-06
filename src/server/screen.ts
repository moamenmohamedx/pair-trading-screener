// Runs a screen: universe -> closes -> every pair through src/stats/ -> stored results.
// Every pair tested is stored, because the adjusted p-value needs all of them; a screen read
// back lists only the cointegrated ones (LINK_REAL points on "is the link real").
//
// No look-ahead: a screen is "as of" its data date, the latest fully closed daily candle at
// the time it runs. A candle that has not closed yet is never stored, and every close the
// statistics see is read from the candles table up to and including the data date.
import type { Database } from "bun:sqlite";
import { benjaminiHochberg } from "../stats/fdr";
import { isSetup, LINK_REAL, relationshipScore, type Half, type Label, type Score } from "../stats/score";
import type { Fetched, MarketData } from "./bybit";
import { recordEvent } from "./db";
import { analyseEveryPair } from "./pairs";

export const LOOKBACK = 180;
// Coins fetched at once. The client spaces request starts itself; this keeps a few in flight
// so the network's latency overlaps.
const FETCH_CONCURRENCY = 8;

export interface PairRow {
  /** The alphabetically first symbol, so a pair is the same row across screens. Spread = A - beta * B. */
  symbolA: string;
  symbolB: string;
  alpha: number;
  beta: number;
  stat: number;
  pValue: number;
  /** Benjamini-Hochberg across every pair tested in the screen. */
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
  /** How many pairs were tested: every pair of `universe`. */
  pairsTested: number;
  /** The cointegrated pairs only (adjusted p-value < 0.05), sorted by |stretch|, largest first. */
  pairs: PairRow[];
}

/** Where a running refresh is: listing the coins, fetching their closes, testing pairs, or saving the screen. */
export type Progress =
  | { stage: "listing" }
  | { stage: "fetching"; done: number; total: number }
  | { stage: "testing"; done: number; total: number }
  | { stage: "saving" };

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
  { lookback = LOOKBACK, onProgress }: { lookback?: number; onProgress?: (progress: Progress) => void } = {},
): Promise<{ ok: true; screen: Screen } | { ok: false; reason: string }> {
  const dataDate = dataDateAt(now);
  const firstDay = utcDay(Date.parse(dataDate) - (lookback - 1) * DAY_MS);

  onProgress?.({ stage: "listing" });
  const universe = await market.universe();
  if (!universe.ok) return universe;

  const addCandle = db.query("INSERT OR IGNORE INTO candles (symbol, day, close) VALUES (?, ?, ?)");
  const lastStored = db.query("SELECT max(day) AS day FROM candles WHERE symbol = ?");
  const readCloses = db.query("SELECT close FROM candles WHERE symbol = ? AND day BETWEEN ? AND ? ORDER BY day");

  // A coin's window of closes, or why it is skipped (`down`: Bybit failed as a whole).
  async function coinCloses(symbol: string): Promise<Fetched<number[]>> {
    // Stored closes are reused: fetch only the days after the last one stored, within the window.
    const { day: last } = lastStored.get(symbol) as { day: string | null };
    if (last === null || last < dataDate) {
      const next = last === null ? firstDay : utcDay(Date.parse(last) + DAY_MS);
      const fetched = await market.dailyCloses(symbol, next > firstDay ? next : firstDay);
      if (!fetched.ok) return { ...fetched, reason: fetched.down ? fetched.reason : `fetch failed: ${fetched.reason}` };
      db.transaction(() => {
        for (const c of fetched.data) if (c.day <= dataDate) addCandle.run(symbol, c.day, c.close);
      })();
    }
    const window = (readCloses.all(symbol, firstDay, dataDate) as { close: number }[]).map((r) => r.close);
    if (window.length < lookback) return { ok: false, reason: `only ${window.length} of ${lookback} daily closes up to ${dataDate}` };
    return { ok: true, data: window };
  }

  // A few coins at a time; each outcome is kept at its place in the universe, so the screen
  // and its skipped list come out in the universe's order whatever finishes first.
  const outcomes: Fetched<number[]>[] = [];
  let next = 0;
  let fetched = 0;
  let down: string | null = null;
  const lane = async () => {
    // Once Bybit is down, start nothing new: the ones in flight finish, then the refresh fails.
    while (down === null && next < universe.data.length) {
      const k = next++;
      const outcome = await coinCloses(universe.data[k]!);
      if (!outcome.ok && outcome.down) down ??= outcome.reason;
      outcomes[k] = outcome;
      onProgress?.({ stage: "fetching", done: ++fetched, total: universe.data.length });
    }
  };
  onProgress?.({ stage: "fetching", done: 0, total: universe.data.length });
  await Promise.all(Array.from({ length: FETCH_CONCURRENCY }, lane));
  // Bybit down or blocked is a failed refresh, not a screen: saving one with most coins
  // skipped would replace the last good screen for this date. Candles stored so far are kept.
  if (down !== null) return { ok: false, reason: down };

  const closes = new Map<string, number[]>();
  const skipped: Skipped[] = [];
  universe.data.forEach((symbol, k) => {
    const outcome = outcomes[k]!;
    if (outcome.ok) closes.set(symbol, outcome.data);
    else skipped.push({ symbol, reason: outcome.reason });
  });
  if (closes.size < 2) {
    return { ok: false, reason: `fewer than 2 coins have ${lookback} daily closes up to ${dataDate}, so there is no pair to test` };
  }

  const symbols = [...closes.keys()].sort();
  let analysed;
  try {
    analysed = await analyseEveryPair(
      symbols,
      symbols.map((s) => closes.get(s)!),
      { onProgress: (done, total) => onProgress?.({ stage: "testing", done, total }) },
    );
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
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

  onProgress?.({ stage: "saving" });
  saveScreen(db, { dataDate, lookback, universe: symbols, skipped, createdAt: now.toISOString(), pairs });
  try {
    recordEvent(db, "screen_completed", now);
  } catch (err) {
    console.error("screen saved, but recording screen_completed failed:", err);
  }
  return { ok: true, screen: latestScreen(db)! };
}

/**
 * Saves a screen, replacing any earlier screen for the same data date. `pairs` is every pair
 * tested, cointegrated or not: all of them are stored, and reading the screen back lists only
 * the cointegrated ones.
 */
export function saveScreen(db: Database, screen: Omit<Screen, "pairsTested">): void {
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
const SCORED = "EXISTS (SELECT 1 FROM pair_results WHERE screen_id = screens.id AND score_real IS NOT NULL)";

/** The scored screen with the latest data date, or null before the first refresh. */
export function latestScreen(db: Database): Screen | null {
  const row = db.query(`SELECT * FROM screens WHERE ${SCORED} ORDER BY data_date DESC LIMIT 1`).get() as ScreenRow | null;
  return row && readScreen(db, row);
}

/**
 * Distinct pairs that were a setup on any screen of the `days` data dates ending on today's.
 * Reading only the cointegrated pairs misses none: a setup is Strong, and Strong needs LINK_REAL.
 */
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

/** Every pair tested on the screen of `dataDate`, cointegrated or not, in the order tested. */
export function allPairs(db: Database, dataDate: string): PairRow[] {
  return (
    db
      .query("SELECT pair_results.* FROM pair_results JOIN screens ON screens.id = screen_id WHERE data_date = ? ORDER BY pair_results.rowid")
      .all(dataDate) as PairResultRow[]
  ).map(toPairRow);
}

// The cointegrated pairs only: the table lists nothing else, so nothing else is read or sent.
function readScreen(db: Database, row: ScreenRow): Screen {
  const pairs = (
    db
      .query("SELECT * FROM pair_results WHERE screen_id = ? AND score_real = ? ORDER BY abs(z_score) DESC, symbol_a, symbol_b")
      .all(row.id, LINK_REAL) as PairResultRow[]
  ).map(toPairRow);
  const { n } = db.query("SELECT count(*) AS n FROM pair_results WHERE screen_id = ?").get(row.id) as { n: number };
  return {
    dataDate: row.data_date,
    lookback: row.lookback,
    universe: JSON.parse(row.universe) as string[],
    skipped: JSON.parse(row.skipped) as Skipped[],
    createdAt: row.created_at,
    pairsTested: n,
    pairs,
  };
}

interface PairResultRow {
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
}

function toPairRow(p: PairResultRow): PairRow {
  return {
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
  };
}
