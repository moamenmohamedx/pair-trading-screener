// `bun run stats`: prints the PRD's bet signal, always the same five lines. With no database
// (a fresh clone) it prints none, zeros and n/a, and does not create one.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { openDb } from "../src/server/db";
import { latestScreen, setupsInLastDays, type Screen } from "../src/server/screen";

const path = join(process.env.DATA_DIR ?? "data", "app.db");
let screen: Screen | null = null;
let setups = 0;
if (existsSync(path)) {
  const db = openDb(path);
  screen = latestScreen(db);
  setups = setupsInLastDays(db, new Date());
  db.close();
}
console.log(`screen_date: ${screen?.dataDate ?? "none"}`);
console.log(`pairs_screened: ${screen?.pairs.length ?? 0}`);
console.log(`pairs_strong: ${screen?.pairs.filter((p) => p.score.label === "Strong").length ?? 0}`);
console.log(`setups_last_7_days: ${setups}`);
// Phase 4's reversion check fills this.
console.log("reversion_flagged_vs_random: n/a");
