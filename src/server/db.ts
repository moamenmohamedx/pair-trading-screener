import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Every event the app records, named once. The server writes them and `bun run stats` reads them,
// so both import this list instead of typing the strings.
export const EVENT_TYPES = ["screen_completed"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

const PHASE_2_COLUMNS = [
  ["p_value_adj", "REAL"],
  ["half_life", "REAL"],
  ["h1_p_value", "REAL"],
  ["h1_beta", "REAL"],
  ["h2_p_value", "REAL"],
  ["h2_beta", "REAL"],
  ["score_real", "INTEGER"],
  ["score_held", "INTEGER"],
  ["score_speed", "INTEGER"],
  ["score_steady", "INTEGER"],
  ["score", "INTEGER"],
  ["label", "TEXT"],
] as const;

// One SQLite file holds the app's data. Tables are created here, and schema changes
// are additive: add a table or a column, never drop or rename one.
export function openDb(path: string): Database {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(`CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    at TEXT NOT NULL
  );`);
  // One closed daily candle: day is its UTC start date. Fetched once; a refresh adds missing days.
  db.exec(`CREATE TABLE IF NOT EXISTS candles (
    symbol TEXT NOT NULL,
    day TEXT NOT NULL,
    close REAL NOT NULL,
    PRIMARY KEY (symbol, day)
  );`);
  // One screen per data date. universe and skipped are JSON: the symbols screened, and
  // [{symbol, reason}] for every coin left out.
  db.exec(`CREATE TABLE IF NOT EXISTS screens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data_date TEXT NOT NULL UNIQUE,
    lookback INTEGER NOT NULL,
    universe TEXT NOT NULL,
    skipped TEXT NOT NULL,
    created_at TEXT NOT NULL
  );`);
  db.exec(`CREATE TABLE IF NOT EXISTS pair_results (
    screen_id INTEGER NOT NULL REFERENCES screens(id),
    symbol_a TEXT NOT NULL,
    symbol_b TEXT NOT NULL,
    alpha REAL NOT NULL,
    beta REAL NOT NULL,
    adf_stat REAL NOT NULL,
    p_value REAL NOT NULL,
    cointegrated INTEGER NOT NULL,
    z_score REAL NOT NULL,
    used_lag INTEGER NOT NULL
  );`);
  // Added in Phase 2: the adjusted p-value, days to half-close (null when the spread does not
  // revert), each half's p-value and beta, and the relationship score with its four checks.
  // Nullable, because Phase 1 rows have none of them.
  const has = new Set((db.query("PRAGMA table_info(pair_results)").all() as { name: string }[]).map((c) => c.name));
  for (const [name, type] of PHASE_2_COLUMNS) {
    if (!has.has(name)) db.exec(`ALTER TABLE pair_results ADD COLUMN ${name} ${type}`);
  }
  // Added in Phase 2b: a screen stores every pair tested (about 149,000) but reads back only the
  // cointegrated ones, so reading one screen must not scan every screen's rows.
  db.exec("CREATE INDEX IF NOT EXISTS pair_results_screen ON pair_results(screen_id, score_real)");
  return db;
}

export function recordEvent(db: Database, type: EventType, at = new Date()): void {
  db.query("INSERT INTO events (type, at) VALUES (?, ?)").run(type, at.toISOString());
}
