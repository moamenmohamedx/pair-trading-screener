import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import type { Hono } from "hono";
import { reference } from "../../reference/answers";
import { createApp, serve } from "./app";
import { openDb } from "./db";
import { fakeMarket, walk } from "./fake-market";
import { dataDateAt, type Progress, type Screen } from "./screen";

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
// The reference "cointegrated" pair among three independent walks: 5 coins, 10 pairs tested,
// and the API holds back the ones that are not cointegrated. A new listing and a coin Bybit
// refuses sit among them.
const dataDate = dataDateAt(new Date());
const linked = reference.cases.find((c) => c.name === "cointegrated")!;
const market = fakeMarket(
  ["AUSDT", "BUSDT", "NEWUSDT", "C1USDT", "REFUSEDUSDT", "C2USDT", "C3USDT"],
  {
    AUSDT: linked.a,
    BUSDT: linked.b,
    C1USDT: walk(1, 200),
    C2USDT: walk(2, 200),
    C3USDT: walk(3, 200),
    NEWUSDT: walk(99, 30),
    REFUSEDUSDT: "Bybit refused /v5/market/kline: symbol invalid (retCode 10001)",
  },
  dataDate,
);

const refresh = (app = createApp(db, market)) => app.request("/api/screen/refresh", { method: "POST" });
const latest = async (app = createApp(db, market)) =>
  ((await (await app.request("/api/screen/latest")).json()) as { screen: Screen | null }).screen;
const progress = async (app: Hono) =>
  ((await (await app.request("/api/screen/refresh")).json()) as { progress: Progress | null }).progress;

test("health answers ok", async () => {
  const res = await createApp(db, market).request("/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});

test("before the first refresh there is no screen", async () => {
  expect(await latest()).toBeNull();
});

test("refresh tests every pair of every eligible coin and sends only the cointegrated ones, sorted by |stretch|", async () => {
  const res = await refresh();
  expect(res.status).toBe(200);
  const { screen } = (await res.json()) as { screen: Screen };
  expect(screen.dataDate).toBe(dataDate);
  expect(screen.lookback).toBe(180);
  expect(screen.universe).toEqual(["AUSDT", "BUSDT", "C1USDT", "C2USDT", "C3USDT"]);
  expect(screen.skipped).toEqual([
    { symbol: "NEWUSDT", reason: `only 30 of 180 daily closes up to ${dataDate}` },
    { symbol: "REFUSEDUSDT", reason: "fetch failed: Bybit refused /v5/market/kline: symbol invalid (retCode 10001)" },
  ]);
  expect(screen.pairsTested).toBe(10);
  expect(db.query("SELECT count(*) AS n FROM pair_results").get()).toEqual({ n: 10 });
  expect(screen.pairs.map((p) => `${p.symbolA}/${p.symbolB}`)).toContain("AUSDT/BUSDT");
  expect(screen.pairs.length).toBeLessThan(10);
  expect(screen.pairs.every((p) => p.score.real === 4 && p.pAdjusted < 0.05)).toBe(true);
  const sizes = screen.pairs.map((p) => Math.abs(p.stretch));
  expect(sizes).toEqual([...sizes].sort((x, y) => y - x));
  expect(await latest()).toEqual(screen);
});

test("a failed refresh answers 502 and keeps the last screen", async () => {
  await refresh();
  const before = await latest();
  const reason = "Bybit answered HTTP 403 for /v5/market/instruments-info: access refused (too many requests from this IP, or the region is blocked)";
  const down = createApp(db, fakeMarket(reason, {}, dataDate));
  const res = await refresh(down);
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: reason });
  expect(await latest(down)).toEqual(before);
});

test("Bybit going down partway answers 502 and keeps the last screen", async () => {
  await refresh();
  const before = await latest();
  const down = { down: "could not reach Bybit /v5/market/kline: no answer within 10 s" };
  // Coins the first refresh did not fetch, so the refresh has to ask Bybit for them.
  const res = await refresh(createApp(db, fakeMarket(["D1USDT", "D2USDT"], { D1USDT: walk(4, 200), D2USDT: down }, dataDate)));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: "could not reach Bybit /v5/market/kline: no answer within 10 s" });
  expect(await latest()).toEqual(before);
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

test("while a refresh runs, its progress is readable and a second refresh answers 409", async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const app = createApp(db, { ...market, universe: () => held.then(() => market.universe()) });
  expect(await progress(app)).toBeNull();
  const running = refresh(app);
  expect(await progress(app)).toEqual({ stage: "listing" });
  const second = await refresh(app);
  expect(second.status).toBe(409);
  expect(await second.json()).toEqual({ error: "a refresh is already running" });
  release();
  expect((await running).status).toBe(200);
  expect(await progress(app)).toBeNull();
});

test("a refresh slower than Bun's default 10-second idle timeout still answers", async () => {
  const slow = { ...market, universe: () => Bun.sleep(15_000).then(() => market.universe()) };
  const server = serve(createApp(db, slow), 0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/screen/refresh`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { screen: Screen }).screen.pairsTested).toBe(10);
  } finally {
    server.stop(true);
  }
}, 30_000);
