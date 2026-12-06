import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "./db";
import { latestScreen } from "./screen";

test("opening a Phase 1 database adds the score columns and the screen index, and keeps its rows", () => {
  const dir = mkdtempSync(join(tmpdir(), "db-test-"));
  try {
    const path = join(dir, "app.db");
    const old = new Database(path, { create: true });
    old.exec(`CREATE TABLE screens (id INTEGER PRIMARY KEY AUTOINCREMENT, data_date TEXT NOT NULL UNIQUE,
      lookback INTEGER NOT NULL, universe TEXT NOT NULL, skipped TEXT NOT NULL, created_at TEXT NOT NULL);`);
    old.exec(`CREATE TABLE pair_results (screen_id INTEGER NOT NULL REFERENCES screens(id), symbol_a TEXT NOT NULL,
      symbol_b TEXT NOT NULL, alpha REAL NOT NULL, beta REAL NOT NULL, adf_stat REAL NOT NULL, p_value REAL NOT NULL,
      cointegrated INTEGER NOT NULL, z_score REAL NOT NULL, used_lag INTEGER NOT NULL);`);
    old.exec(`INSERT INTO screens VALUES (1, '2026-12-01', 180, '["AUSDT","BUSDT"]', '[]', '2026-12-02T08:00:00.000Z');`);
    old.exec(`INSERT INTO pair_results VALUES (1, 'AUSDT', 'BUSDT', 0, 1, -2, 0.3, 0, 1.5, 0);`);
    old.close();

    const db = openDb(path);
    const columns = (db.query("PRAGMA table_info(pair_results)").all() as { name: string }[]).map((c) => c.name);
    expect(columns).toContain("p_value_adj");
    expect(columns).toContain("label");
    const indexes = (db.query("PRAGMA index_list(pair_results)").all() as { name: string }[]).map((i) => i.name);
    expect(indexes).toContain("pair_results_screen");
    expect(db.query("SELECT count(*) AS n FROM pair_results").get()).toEqual({ n: 1 });
    // A screen stored before scores existed is not shown as if it had them.
    expect(latestScreen(db)).toBeNull();
    db.close();
    openDb(path).close(); // opening again adds nothing twice
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
