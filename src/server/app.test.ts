import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { createApp, serve } from "./app";
import { openDb } from "./db";
import { fakeMarket, walk } from "./fake-market";
import { dataDateAt, type Screen } from "./screen";
import { LABELS } from "../stats/score";

let dir: string;
let db: Database;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "app-test-"));
  db = openDb(join(dir, "app.db"));
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

// The route screens as of the real clock, so the fake's history ends on today's data date.
// 102 usable coins, so the default screen size of 100 is what stops the walk; a new listing
// and a coin whose fetch fails sit near the top of the turnover order.
const dataDate = dataDateAt(new Date());
const coins = Array.from({ length: 102 }, (_, i) => `C${String(i).padStart(3, "0")}USDT`);
const market = fakeMarket(
  [coins[0]!, "NEWUSDT", "DOWNUSDT", ...coins.slice(1)],
  {
    ...Object.fromEntries(coins.map((c, i) => [c, walk(i + 1, 200)])),
    NEWUSDT: walk(99, 30),
    DOWNUSDT: "could not reach Bybit",
  },
  dataDate,
);

// Every test but the default-size one screens 5 coins (10 pairs), so the suite stays quick.
const SMALL = { size: 5 };
const refresh = (app = createApp(db, market, SMALL)) => app.request("/api/screen/refresh", { method: "POST" });
const latest = async (app = createApp(db, market, SMALL)) =>
  ((await (await app.request("/api/screen/latest")).json()) as { screen: Screen | null }).screen;

test("health answers ok", async () => {
  const res = await createApp(db, market).request("/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});

test("before the first refresh there is no screen", async () => {
  expect(await latest()).toBeNull();
});

test("refresh screens every pair of the top 100 coins, scored, sorted by |stretch|, with its date, window and skipped coins", async () => {
  const res = await refresh(createApp(db, market));
  expect(res.status).toBe(200);
  const { screen } = (await res.json()) as { screen: Screen };
  expect(screen.dataDate).toBe(dataDate);
  expect(screen.lookback).toBe(180);
  expect(screen.universe).toEqual(coins.slice(0, 100));
  expect(screen.pairs).toHaveLength(4950);
  const sizes = screen.pairs.map((p) => Math.abs(p.stretch));
  expect(sizes).toEqual([...sizes].sort((x, y) => y - x));
  for (const p of screen.pairs) {
    expect(p.pAdjusted).toBeGreaterThanOrEqual(p.pValue);
    expect(p.score.total).toBe(p.score.real + p.score.held + p.score.speed + p.score.steady);
    expect(LABELS).toContain(p.score.label);
    expect(p.halves).toHaveLength(2);
    expect(p.halfLife === null || p.halfLife > 0).toBe(true);
  }
  expect(screen.skipped).toEqual([
    { symbol: "NEWUSDT", reason: `only 30 of 180 daily closes up to ${dataDate}` },
    { symbol: "DOWNUSDT", reason: "fetch failed: could not reach Bybit" },
  ]);
  expect(await latest()).toEqual(screen);
}, 60_000);

test("a failed refresh answers 502 and keeps the last screen", async () => {
  await refresh();
  const before = await latest();
  const down = createApp(db, fakeMarket("Bybit answered HTTP 403 for /v5/market/tickers", {}, dataDate), SMALL);
  const res = await refresh(down);
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: "Bybit answered HTTP 403 for /v5/market/tickers" });
  expect(await latest(down)).toEqual(before);
});

test("the last screen survives a restart", async () => {
  await refresh();
  const before = await latest();
  db.close();
  db = openDb(join(dir, "app.db")); // afterEach closes this one
  expect(await latest()).toEqual(before);
});

test("a second refresh on the same data date replaces the screen", async () => {
  await refresh();
  await refresh();
  expect(db.query("SELECT count(*) AS n FROM screens").get()).toEqual({ n: 1 });
  expect(db.query("SELECT count(*) AS n FROM pair_results").get()).toEqual({ n: 10 });
});

test("a refresh where too few coins can be fetched answers 502 and keeps the last screen", async () => {
  await refresh();
  const before = await latest();
  const allDown = Object.fromEntries([...coins, "NEWUSDT", "DOWNUSDT"].map((c) => [c, "no answer within 10 s"]));
  // Coins the first refresh did not reach, so none of their closes are stored yet.
  const res = await refresh(createApp(db, fakeMarket(coins.slice(50), allDown, dataDate), SMALL));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({
    error: "only 0 of 5 coins could be screened; last skipped: C101USDT (fetch failed: no answer within 10 s)",
  });
  expect(await latest()).toEqual(before);
});

test("a refresh slower than Bun's default 10-second idle timeout still answers", async () => {
  const slow = { ...market, universe: () => Bun.sleep(15_000).then(() => market.universe()) };
  const server = serve(createApp(db, slow, SMALL), 0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/screen/refresh`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { screen: Screen }).screen.pairs).toHaveLength(10);
  } finally {
    server.stop(true);
  }
}, 30_000);
