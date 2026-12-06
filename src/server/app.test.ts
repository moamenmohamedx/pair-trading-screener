import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { createApp } from "./app";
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
const dataDate = dataDateAt(new Date());
const market = fakeMarket(
  ["BTCUSDT", "ETHUSDT", "NEWUSDT", "DOWNUSDT", "SOLUSDT", "XRPUSDT"],
  {
    BTCUSDT: walk(11, 200),
    ETHUSDT: walk(12, 200),
    NEWUSDT: walk(13, 30),
    DOWNUSDT: "could not reach Bybit",
    SOLUSDT: walk(14, 200),
    XRPUSDT: walk(15, 200),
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
  expect(screen.universe).toEqual(["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT"]);
  expect(screen.pairs).toHaveLength(6);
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
  expect(db.query("SELECT count(*) AS n FROM pair_results").get()).toEqual({ n: 6 });
});
