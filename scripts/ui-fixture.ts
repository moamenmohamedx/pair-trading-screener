// `bun scripts/ui-fixture.ts <data dir> [rows]`: writes a synthetic screen of about `rows`
// cointegrated pairs (default 10,000) among ten times as many tested into <data dir>/app.db,
// to try the table at size with
// `DATA_DIR=<data dir> bun run dev`. Never point it at your real data directory: it replaces
// today's screen there.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openDb } from "../src/server/db";
import { dataDateAt } from "../src/server/day";
import { LOOKBACK, saveScreen } from "../src/server/screen";
import { fixtureRows } from "../src/web/fixture";

const [dir, size = "10000"] = process.argv.slice(2);
if (!dir) {
  console.error("usage: bun scripts/ui-fixture.ts <data dir> [rows]");
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
const pairs = fixtureRows(Number(size) * 10, { cointegrated: 0.1 });
const universe = [...new Set(pairs.flatMap((p) => [p.symbolA, p.symbolB]))].sort();
const db = openDb(join(dir, "app.db"));
saveScreen(db, {
  dataDate: dataDateAt(new Date()),
  lookback: LOOKBACK,
  universe,
  skipped: [
    { symbol: "NEWUSDT", reason: `only 96 of ${LOOKBACK} daily closes` },
    { symbol: "DOWNUSDT", reason: "fetch failed: timed out" },
  ],
  createdAt: new Date().toISOString(),
  pairs,
});
db.close();
const listed = pairs.filter((p) => p.pAdjusted < 0.05).length;
console.log(`wrote ${listed} cointegrated of ${pairs.length} pairs tested, ${universe.length} coins, to ${join(dir, "app.db")}`);
