import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { openDb } from "./db";
import { fakeMarket, walk, type FetchLog } from "./fake-market";
import { expectClose, reference, type ReferencePair } from "../../reference/answers";
import { allPairs, dataDateAt, latestScreen, runScreen, type PairRow, type Progress } from "./screen";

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

test("every eligible coin is screened; a short coin and a failed fetch are skipped with their reason, in universe order", async () => {
  const market = fakeMarket(
    ["ZUSDT", "FAILUSDT", "XUSDT", "NEWUSDT", "YUSDT"],
    { FAILUSDT: "Bybit refused /v5/market/kline: symbol invalid", XUSDT: walk(1, 200), NEWUSDT: walk(2, 120), YUSDT: walk(3, 200), ZUSDT: walk(4, 200) },
    "2026-12-06",
  );
  const result = await runScreen(db, market, now);
  if (!result.ok) throw new Error(result.reason);
  expect(result.screen.universe).toEqual(["XUSDT", "YUSDT", "ZUSDT"]);
  expect(result.screen.skipped).toEqual([
    { symbol: "FAILUSDT", reason: "fetch failed: Bybit refused /v5/market/kline: symbol invalid" },
    { symbol: "NEWUSDT", reason: "only 119 of 180 daily closes up to 2026-12-05" },
  ]);
  expect(result.screen.pairsTested).toBe(3);
  expect(allPairs(db, "2026-12-05").map((p) => [p.symbolA, p.symbolB])).toEqual([
    ["XUSDT", "YUSDT"],
    ["XUSDT", "ZUSDT"],
    ["YUSDT", "ZUSDT"],
  ]);
});

test("Bybit down fails the refresh: no screen is saved, and the candles stored so far are kept", async () => {
  const coins = { AUSDT: walk(1, 200), BUSDT: walk(2, 200), CUSDT: walk(3, 200) };
  const first = await runScreen(db, fakeMarket(["AUSDT", "BUSDT", "CUSDT"], coins, "2026-12-05"), now);
  if (!first.ok) throw new Error(first.reason);

  const tomorrow = new Date(now.getTime() + 86_400_000);
  const down = { down: "could not reach Bybit /v5/market/kline: no answer within 10 s" };
  const result = await runScreen(db, fakeMarket(["AUSDT", "BUSDT", "CUSDT"], { ...coins, BUSDT: down }, "2026-12-06"), tomorrow);
  expect(result).toEqual({ ok: false, reason: "could not reach Bybit /v5/market/kline: no answer within 10 s" });
  expect(latestScreen(db)).toEqual(first.screen);
  // AUSDT's new day was fetched before BUSDT failed, and is kept so trying again is quick.
  expect(db.query("SELECT count(*) AS n FROM candles WHERE symbol = 'AUSDT' AND day = '2026-12-06'").get()).toEqual({ n: 1 });
});

test("fewer than two coins with a full window is a failed refresh, not a screen", async () => {
  const market = fakeMarket(["AUSDT", "NEWUSDT"], { AUSDT: walk(1, 200), NEWUSDT: walk(2, 30) }, "2026-12-05");
  expect(await runScreen(db, market, now)).toEqual({ ok: false, reason: "fewer than 2 coins have 180 daily closes up to 2026-12-05, so there is no pair to test" });
  expect(latestScreen(db)).toBeNull();
});

test("progress reports fetching every coin, testing every pair, then saving", async () => {
  const coins = { AUSDT: walk(1, 200), BUSDT: walk(2, 200), CUSDT: walk(3, 200), NEWUSDT: walk(4, 10) };
  const progress: Progress[] = [];
  const result = await runScreen(db, fakeMarket(Object.keys(coins), coins, "2026-12-05"), now, { onProgress: (p) => progress.push(p) });
  if (!result.ok) throw new Error(result.reason);
  expect(progress).toEqual([
    { stage: "listing" },
    { stage: "fetching", done: 0, total: 4 },
    { stage: "fetching", done: 1, total: 4 },
    { stage: "fetching", done: 2, total: 4 },
    { stage: "fetching", done: 3, total: 4 },
    { stage: "fetching", done: 4, total: 4 },
    { stage: "testing", done: 3, total: 3 },
    { stage: "saving" },
  ]);
});

test("no look-ahead: closes after the data date, including the bar still forming, change nothing", async () => {
  const coins = (extra: number) => ({
    AUSDT: walk(5, 200 + extra),
    BUSDT: walk(6, 200 + extra),
    CUSDT: walk(7, 200 + extra),
  });
  const asOf = await runScreen(db, fakeMarket(["AUSDT", "BUSDT", "CUSDT"], coins(0), "2026-12-05"), now);
  const asOfPairs = allPairs(db, "2026-12-05");
  // The same history plus the forming bar and four days that have not happened yet at `now`.
  const later = await runScreen(db, fakeMarket(["AUSDT", "BUSDT", "CUSDT"], coins(5), "2026-12-10"), now);
  if (!asOf.ok || !later.ok) throw new Error("screen failed");
  expect(later.screen.dataDate).toBe("2026-12-05");
  expect(allPairs(db, "2026-12-05")).toEqual(asOfPairs);
  expect(asOfPairs).toHaveLength(3);
  // A candle that has not closed is never stored, so a later refresh stores its final close.
  expect(db.query("SELECT count(*) AS n FROM candles WHERE day > '2026-12-05'").get()).toEqual({ n: 0 });
});

test("each stored row carries the reference answers for its pair, with A the first symbol", async () => {
  for (const [i, c] of reference.cases.entries()) {
    // Named so the case's `a` is the alphabetically first symbol, and new per case because
    // stored candles are reused.
    const [a, b] = [`A${i}USDT`, `Z${i}USDT`];
    const market = fakeMarket([b, a], { [a]: c.a, [b]: c.b }, "2026-12-05");
    const result = await runScreen(db, market, now);
    if (!result.ok) throw new Error(result.reason);
    // Read every stored pair: a case that is not cointegrated is stored but not listed.
    const [row] = allPairs(db, result.screen.dataDate);
    expect([row!.symbolA, row!.symbolB]).toEqual([a, b]);
    expectClose(row!.beta, c.beta, `${c.name} beta`);
    expectClose(row!.stat, c.stat, `${c.name} stat`);
    expectClose(row!.pValue, c.pValue, `${c.name} p-value`);
    expectClose(row!.stretch, c.stretch, `${c.name} stretch`);
    expect(row!.cointegrated).toBe(c.cointegrated);
    expectReferencePair(row!, { ...c, pAdjusted: c.pValue }, c.name); // one pair: BH with m = 1 changes nothing
  }
});

test("the adjusted p-value and the score are taken across every pair in the screen", async () => {
  const { closes, pairs } = reference.screen;
  const symbols = Object.keys(closes);
  const result = await runScreen(db, fakeMarket(symbols, closes, "2026-12-05"), now);
  if (!result.ok) throw new Error(result.reason);
  const stored = allPairs(db, result.screen.dataDate);
  expect(stored).toHaveLength(pairs.length);
  for (const ref of pairs) {
    const row = stored.find((p) => p.symbolA === ref.symbolA && p.symbolB === ref.symbolB)!;
    expectClose(row.pValue, ref.pValue, `${ref.symbolA}/${ref.symbolB} p-value`);
    expectReferencePair(row, ref, `${ref.symbolA}/${ref.symbolB}`);
  }
});

test("on 1,035 reference pairs, every pair is stored with statsmodels' adjusted p-value and only adjusted p < 0.05 is listed", async () => {
  const { closes, pairs } = reference.fdrScreen;
  const result = await runScreen(db, fakeMarket(Object.keys(closes), closes, "2026-12-05"), now);
  if (!result.ok) throw new Error(result.reason);
  expect(result.screen.pairsTested).toBe(1035);
  const stored = allPairs(db, result.screen.dataDate);
  expect(stored.map((p) => [p.symbolA, p.symbolB])).toEqual(pairs.map((p) => [p.symbolA, p.symbolB]));
  stored.forEach((row, k) => {
    expectClose(row.pValue, pairs[k]!.pValue, `${row.symbolA}/${row.symbolB} p-value`);
    expectClose(row.pAdjusted, pairs[k]!.pAdjusted, `${row.symbolA}/${row.symbolB} adjusted p`);
  });
  const listed = (ps: { symbolA: string; symbolB: string }[]) => ps.map((p) => `${p.symbolA}/${p.symbolB}`).sort();
  expect(listed(result.screen.pairs)).toEqual(listed(pairs.filter((p) => p.pAdjusted < 0.05)));
  expect(result.screen.pairs.every((p) => p.score.real === 4)).toBe(true);
}, 60_000);

function expectReferencePair(row: PairRow, ref: Omit<ReferencePair, "symbolA" | "symbolB">, what: string): void {
  expectClose(row.pAdjusted, ref.pAdjusted, `${what} adjusted p`);
  if (ref.halfLife === null) expect(row.halfLife).toBeNull();
  else expectClose(row.halfLife!, ref.halfLife, `${what} half-life`);
  row.halves.forEach((h, i) => {
    expectClose(h.pValue, ref.halves[i]!.pValue, `${what} half ${i + 1} p-value`);
    expectClose(h.beta, ref.halves[i]!.beta, `${what} half ${i + 1} beta`);
  });
  expect(row.score).toEqual(ref.score);
}

test("stored closes are reused: a refresh fetches only the days after the last one stored", async () => {
  const universe = ["AUSDT", "BUSDT"];
  const coins = (extra: number) => ({ AUSDT: walk(8, 200 + extra), BUSDT: walk(9, 200 + extra) });
  const calls: FetchLog = [];
  const first = await runScreen(db, fakeMarket(universe, coins(0), "2026-12-05", calls), now);
  const firstPairs = allPairs(db, "2026-12-05");
  // The first fetch asks from the window's first day.
  expect(calls).toEqual([
    { symbol: "AUSDT", since: "2026-06-09" },
    { symbol: "BUSDT", since: "2026-06-09" },
  ]);

  calls.length = 0;
  const again = await runScreen(db, fakeMarket(universe, coins(0), "2026-12-05", calls), now);
  expect(allPairs(db, "2026-12-05")).toEqual(firstPairs);
  expect(calls).toEqual([]);

  const tomorrow = new Date(now.getTime() + 86_400_000);
  const next = await runScreen(db, fakeMarket(universe, coins(1), "2026-12-06", calls), tomorrow);
  expect(calls).toEqual([
    { symbol: "AUSDT", since: "2026-12-06" },
    { symbol: "BUSDT", since: "2026-12-06" },
  ]);
  if (!first.ok || !again.ok || !next.ok) throw new Error("screen failed");
  // The new day is screened from the stored closes plus the one fetched.
  const empty = openDb(":memory:");
  const fresh = await runScreen(empty, fakeMarket(universe, coins(1), "2026-12-06"), tomorrow);
  const freshPairs = allPairs(empty, "2026-12-06");
  empty.close();
  if (!fresh.ok) throw new Error(fresh.reason);
  expect(allPairs(db, "2026-12-06")).toEqual(freshPairs);
});
