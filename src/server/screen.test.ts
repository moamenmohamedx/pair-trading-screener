import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { openDb } from "./db";
import { fakeMarket, walk } from "./fake-market";
import { expectClose, reference } from "../../reference/answers";
import { dataDateAt, runScreen } from "./screen";

let dir: string;
let db: Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "screen-test-"));
  db = openDb(join(dir, "app.db"));
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

const now = new Date("2026-12-06T09:30:00Z");

test("the data date is the latest fully closed daily candle", () => {
  expect(dataDateAt(new Date("2026-12-06T00:00:00Z"))).toBe("2026-12-05");
  expect(dataDateAt(new Date("2026-12-06T23:59:59Z"))).toBe("2026-12-05");
});

test("skipped coins are listed with their reason and the walk takes the next coin by turnover", async () => {
  const market = fakeMarket(
    ["FAILUSDT", "XUSDT", "NEWUSDT", "YUSDT", "ZUSDT"],
    { FAILUSDT: "timed out", XUSDT: walk(1, 200), NEWUSDT: walk(2, 120), YUSDT: walk(3, 200), ZUSDT: walk(4, 200) },
    "2026-12-06",
  );
  const result = await runScreen(db, market, now, { size: 2, lookback: 180 });
  if (!result.ok) throw new Error(result.reason);
  expect(result.screen.universe).toEqual(["XUSDT", "YUSDT"]);
  expect(result.screen.skipped).toEqual([
    { symbol: "FAILUSDT", reason: "fetch failed: timed out" },
    { symbol: "NEWUSDT", reason: "only 119 of 180 daily closes up to 2026-12-05" },
  ]);
  expect(result.screen.pairs.map((p) => [p.symbolA, p.symbolB])).toEqual([["XUSDT", "YUSDT"]]);
});

test("no look-ahead: closes after the data date, including the bar still forming, change nothing", async () => {
  const coins = (extra: number) => ({
    AUSDT: walk(5, 200 + extra),
    BUSDT: walk(6, 200 + extra),
    CUSDT: walk(7, 200 + extra),
  });
  const asOf = await runScreen(db, fakeMarket(["AUSDT", "BUSDT", "CUSDT"], coins(0), "2026-12-05"), now, { size: 3 });
  // The same history plus the forming bar and four days that have not happened yet at `now`.
  const later = await runScreen(db, fakeMarket(["AUSDT", "BUSDT", "CUSDT"], coins(5), "2026-12-10"), now, { size: 3 });
  if (!asOf.ok || !later.ok) throw new Error("screen failed");
  expect(later.screen.dataDate).toBe("2026-12-05");
  expect(later.screen.pairs).toEqual(asOf.screen.pairs);
  expect(later.screen.pairs).toHaveLength(3);
  // A candle that has not closed is never stored, so a later refresh stores its final close.
  expect(db.query("SELECT count(*) AS n FROM candles WHERE day > '2026-12-05'").get()).toEqual({ n: 0 });
});

test("each stored row carries the reference answers for its pair, with A the first symbol", async () => {
  for (const [i, c] of reference.cases.entries()) {
    // Named so the case's `a` is the alphabetically first symbol, and new per case because
    // stored candles are reused.
    const [a, b] = [`A${i}USDT`, `Z${i}USDT`];
    const market = fakeMarket([b, a], { [a]: c.a, [b]: c.b }, "2026-12-05");
    const result = await runScreen(db, market, now, { size: 2 });
    if (!result.ok) throw new Error(result.reason);
    const [row] = result.screen.pairs;
    expect([row!.symbolA, row!.symbolB]).toEqual([a, b]);
    expectClose(row!.beta, c.beta, `${c.name} beta`);
    expectClose(row!.stat, c.stat, `${c.name} stat`);
    expectClose(row!.pValue, c.pValue, `${c.name} p-value`);
    expectClose(row!.stretch, c.stretch, `${c.name} stretch`);
    expect(row!.cointegrated).toBe(c.cointegrated);
  }
});
