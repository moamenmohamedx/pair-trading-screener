import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/server/db";
import { fakeMarket, walk } from "../src/server/fake-market";
import { runScreen } from "../src/server/screen";

const stats = (dataDir: string) =>
  Bun.spawnSync(["bun", "scripts/stats.ts"], { env: { ...process.env, DATA_DIR: dataDir }, stdout: "pipe" }).stdout.toString();

test("stats prints the five lines with none, zeros and n/a on a fresh clone", () => {
  const empty = mkdtempSync(join(tmpdir(), "stats-test-"));
  try {
    expect(stats(empty)).toBe(
      "screen_date: none\npairs_screened: 0\npairs_strong: 0\nsetups_last_7_days: 0\nreversion_flagged_vs_random: n/a\n",
    );
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});

test("stats reads the latest saved screen", async () => {
  const dir = mkdtempSync(join(tmpdir(), "stats-test-"));
  try {
    const db = openDb(join(dir, "app.db"));
    // 4 coins make 6 pairs, so a coin count printed as pairs_screened would show.
    const coins = { AUSDT: walk(1, 200), BUSDT: walk(2, 200), CUSDT: walk(3, 200), DUSDT: walk(4, 200) };
    await runScreen(db, fakeMarket(Object.keys(coins), coins, "2026-12-05"), new Date("2026-12-06T08:00:00Z"), { size: 4 });
    db.close(); // close before the script opens it and before deleting the folder
    expect(stats(dir)).toBe(
      "screen_date: 2026-12-05\npairs_screened: 6\npairs_strong: 0\nsetups_last_7_days: 0\nreversion_flagged_vs_random: n/a\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
