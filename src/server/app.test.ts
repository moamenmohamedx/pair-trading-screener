import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { createApp, serve } from "./app";
import { openDb } from "./db";
import { fakeMarket, walk } from "./fake-market";
import { dataDateAt, type Screen } from "./screen";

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
// 22 usable coins, so the default screen size of 20 is what stops the walk; a new listing
// and a coin whose fetch fails sit near the top of the turnover order.
const dataDate = dataDateAt(new Date());
const coins = Array.from({ length: 22 }, (_, i) => `C${String(i).padStart(2, "0")}USDT`);
const market = fakeMarket(
  ["C00USDT", "NEWUSDT", "DOWNUSDT", ...coins.slice(1)],
  {
    ...Object.fromEntries(coins.map((c, i) => [c, walk(i + 1, 200)])),
    NEWUSDT: walk(99, 30),
    DOWNUSDT: "could not reach Bybit",
  },
  dataDate,
);

const refresh = (app = createApp(db, market)) => app.request("/api/screen/refresh", { method: "POST" });
const latest = async (app = createApp(db, market)) =>
  ((await (await app.request("/api/screen/latest")).json()) as { screen: Screen | null }).screen;

test("health answers ok", async () => {
  const res = await createApp(db, market).request("/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});

test("before the first refresh there is no screen", async () => {
  expect(await latest()).toBeNull();
});

test("refresh screens every pair, sorted by |stretch|, with its date, window and skipped coins", async () => {
  const res = await refresh();
  expect(res.status).toBe(200);
  const { screen } = (await res.json()) as { screen: Screen };
  expect(screen.dataDate).toBe(dataDate);
  expect(screen.lookback).toBe(180);
  expect(screen.universe).toEqual(coins.slice(0, 20));
  expect(screen.pairs).toHaveLength(190);
  const sizes = screen.pairs.map((p) => Math.abs(p.stretch));
  expect(sizes).toEqual([...sizes].sort((x, y) => y - x));
  expect(screen.skipped).toEqual([
    { symbol: "NEWUSDT", reason: `only 30 of 180 daily closes up to ${dataDate}` },
    { symbol: "DOWNUSDT", reason: "fetch failed: could not reach Bybit" },
  ]);
  expect(await latest()).toEqual(screen);
});

test("a failed refresh answers 502 and keeps the last screen", async () => {
  await refresh();
  const before = await latest();
  const down = createApp(db, fakeMarket("Bybit answered HTTP 403 for /v5/market/tickers", {}, dataDate));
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
  expect(await latest(createApp(db, market))).toEqual(before);
});

test("a second refresh on the same data date replaces the screen", async () => {
  await refresh();
  await refresh();
  expect(db.query("SELECT count(*) AS n FROM screens").get()).toEqual({ n: 1 });
  expect(db.query("SELECT count(*) AS n FROM pair_results").get()).toEqual({ n: 190 });
});

test("a refresh where too few coins can be fetched answers 502 and keeps the last screen", async () => {
  await refresh();
  const before = await latest();
  const allDown = Object.fromEntries([...coins, "NEWUSDT", "DOWNUSDT"].map((c) => [c, "no answer within 10 s"]));
  const res = await refresh(createApp(db, fakeMarket(["C00USDT", ...coins.slice(1)], allDown, dataDate)));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({
    error: "only 0 of 20 coins could be screened; last skipped: C21USDT (fetch failed: no answer within 10 s)",
  });
  expect(await latest()).toEqual(before);
});

test("a refresh slower than Bun's default 10-second idle timeout still answers", async () => {
  const slow = { ...market, universe: () => Bun.sleep(15_000).then(() => market.universe()) };
  const server = serve(createApp(db, slow), 0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/api/screen/refresh`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { screen: Screen }).screen.pairs).toHaveLength(190);
  } finally {
    server.stop(true);
  }
}, 30_000);
