import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/server/db";
import { fakeMarket, walk } from "../src/server/fake-market";
import { dataDateAt } from "../src/server/day";
import { runScreen, saveScreen, type PairRow } from "../src/server/screen";
import type { Label } from "../src/stats/score";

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
    await runScreen(db, fakeMarket(Object.keys(coins), coins, "2026-12-05"), new Date("2026-12-06T08:00:00Z"));
    db.close(); // close before the script opens it and before deleting the folder
    expect(stats(dir)).toBe(
      "screen_date: 2026-12-05\npairs_screened: 6\npairs_strong: 0\nsetups_last_7_days: 0\nreversion_flagged_vs_random: n/a\n",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("stats counts Strong pairs on the latest screen and distinct setups over the last 7 data dates", () => {
  const dir = mkdtempSync(join(tmpdir(), "stats-test-"));
  try {
    const db = openDb(join(dir, "app.db"));
    const pair = (symbolA: string, stretch: number, label: Label, total = label === "Strong" ? 10 : 5, real = 4): PairRow => ({
      symbolA,
      symbolB: "ZUSDT",
      alpha: 0,
      beta: 1,
      stat: -4,
      pValue: 0.001,
      pAdjusted: 0.01,
      cointegrated: true,
      stretch,
      usedLag: 0,
      halfLife: 5,
      halves: [
        { pValue: 0.01, beta: 1 },
        { pValue: 0.01, beta: 1 },
      ],
      score: { real, held: 2, speed: 2, steady: 2, total, label },
    });
    const day = (daysAgo: number) => dataDateAt(new Date(Date.now() - daysAgo * 86_400_000));
    const save = (daysAgo: number, pairs: PairRow[]) =>
      saveScreen(db, { dataDate: day(daysAgo), lookback: 180, universe: [], skipped: [], createdAt: "", pairs });
    // Outside the 7 data dates: not counted.
    save(7, [pair("OLDUSDT", 3, "Strong")]);
    // EUSDT scores 8 without the 4 real points, so it is Moderate: not Strong, not a setup.
    // AUSDT is a setup on two screens and counts once; BUSDT on one (negative stretch counts by its size).
    save(6, [pair("AUSDT", 2.5, "Strong"), pair("BUSDT", -2.1, "Strong"), pair("CUSDT", 4, "Moderate")]);
    save(0, [pair("AUSDT", -2, "Strong"), pair("BUSDT", 1.5, "Strong"), pair("CUSDT", 3, "Strong"), pair("DUSDT", 3, "Weak"), pair("EUSDT", 3, "Moderate", 8, 2)]);
    db.close();
    expect(stats(dir)).toBe(
      `screen_date: ${day(0)}
pairs_screened: 5
pairs_strong: 3
setups_last_7_days: 3
reversion_flagged_vs_random: n/a
`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
