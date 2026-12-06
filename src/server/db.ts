import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Every event the app records, named once. The server writes them and `bun run stats` reads them,
// so both import this list instead of typing the strings.
export const EVENT_TYPES = ["screen_completed"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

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
  return db;
}

export function recordEvent(db: Database, type: EventType, at = new Date()): void {
  db.query("INSERT INTO events (type, at) VALUES (?, ?)").run(type, at.toISOString());
}
