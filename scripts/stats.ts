// `bun run stats`: prints the PRD's bet signal, always the same five lines. With no database
// (a fresh clone) it prints none, zeros and n/a, and does not create one.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { openDb } from "../src/server/db";
import { latestScreen, type Screen } from "../src/server/screen";

const path = join(process.env.DATA_DIR ?? "data", "app.db");
let screen: Screen | null = null;
if (existsSync(path)) {
  const db = openDb(path);
  screen = latestScreen(db);
  db.close();
}
console.log(`screen_date: ${screen?.dataDate ?? "none"}`);
console.log(`pairs_screened: ${screen?.pairs.length ?? 0}`);
// Phase 2 fills these two from the Strong label, which does not exist yet.
console.log("pairs_strong: 0");
console.log("setups_last_7_days: 0");
// Phase 4's reversion check fills this.
console.log("reversion_flagged_vs_random: n/a");
