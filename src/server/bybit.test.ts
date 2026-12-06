import { expect, test } from "bun:test";
import { bybitClient } from "./bybit";

// Answers recorded from Bybit's v5 market endpoints, trimmed to a few rows. No network, and no
// real waiting: the client sleeps on a fake clock, and `waits` records every sleep.
type Route = (url: URL) => Response | Promise<Response>;
let clock = 0;
let waits: number[] = [];
const client = (route: Route, minGapMs = 0) => {
  clock = 0;
  waits = [];
  const sleep = async (ms: number) => {
    waits.push(ms);
    clock += ms;
  };
  const fetchFn = (async (input: string | URL | Request) => route(new URL(String(input)))) as typeof fetch;
  return bybitClient(fetchFn, { sleep, now: () => clock, minGapMs });
};
const ok = (result: unknown) => Response.json({ retCode: 0, retMsg: "OK", result });
const candles = () => ok({ symbol: "BTCUSDT", category: "linear", list: [["1796428800000", "89000", "90200", "88800", "90100", "2345", "222"]] });
const oneClose = { ok: true as const, data: [{ day: "2026-12-05", close: 90100 }] };
/** Answers each request with the next of `answers`, counting the requests. */
const inTurn = (...answers: (() => Response)[]) => {
  const route = Object.assign(() => answers[Math.min(route.calls++, answers.length - 1)]!(), { calls: 0 });
  return route;
};

const instrument = (symbol: string, extra: Record<string, string> = {}) => ({
  symbol,
  contractType: "LinearPerpetual",
  status: "Trading",
  baseCoin: symbol.replace(/USDT$|PERP$/, ""),
  quoteCoin: "USDT",
  symbolType: "",
  ...extra,
});

test("the universe is every trading crypto USDT perpetual across every page, alphabetical, with no turnover cut and no stock, ETF, commodity or forex perpetual", async () => {
  const pages: Record<string, unknown[]> = {
    "": [instrument("PEPEUSDT", { symbolType: "innovation" }), instrument("NVDAUSDT", { symbolType: "stock" }), instrument("QQQUSDT", { symbolType: "ETF" })],
    p2: [
      instrument("ETHUSDT"),
      instrument("XAUUSDT", { symbolType: "commodity" }),
      instrument("EURUSDT", { symbolType: "forex" }),
      instrument("BTCUSDT"),
      instrument("OLDUSDT", { status: "Closed" }),
      instrument("ETHPERP", { quoteCoin: "USDC" }),
      instrument("BTCUSDT-26DEC26", { contractType: "LinearFutures" }),
    ],
  };
  const market = client((url) => {
    expect(url.pathname).toBe("/v5/market/instruments-info");
    const cursor = url.searchParams.get("cursor") ?? "";
    return ok({ category: "linear", list: pages[cursor], nextPageCursor: cursor === "" ? "p2" : "" });
  });
  expect(await market.universe()).toEqual({ ok: true, data: ["BTCUSDT", "ETHUSDT", "PEPEUSDT"] });
});

test("daily closes come oldest first, each dated by its candle's UTC start", async () => {
  const market = client((url) => {
    expect(Object.fromEntries(url.searchParams)).toEqual({ category: "linear", symbol: "BTCUSDT", interval: "D", limit: "200" });
    return ok({
      symbol: "BTCUSDT",
      category: "linear",
      list: [
        ["1796515200000", "90100", "91000", "89900", "90500.5", "1234", "111"],
        ["1796428800000", "89000", "90200", "88800", "90100", "2345", "222"],
      ],
    });
  });
  expect(await market.dailyCloses("BTCUSDT")).toEqual({
    ok: true,
    data: [
      { day: "2026-12-05", close: 90100 },
      { day: "2026-12-06", close: 90500.5 },
    ],
  });
});

test("closes from a given day ask Bybit to start at that day's UTC midnight", async () => {
  const market = client((url) => {
    expect(url.searchParams.get("start")).toBe(String(Date.UTC(2026, 11, 5)));
    return ok({ symbol: "BTCUSDT", category: "linear", list: [["1796428800000", "89000", "90200", "88800", "90100", "2345", "222"]] });
  });
  expect(await market.dailyCloses("BTCUSDT", "2026-12-05")).toEqual({ ok: true, data: [{ day: "2026-12-05", close: 90100 }] });
});

test("Bybit refusing one symbol, an HTTP error and a network error all become a reason, never a throw", async () => {
  const refused = client(() => Response.json({ retCode: 10001, retMsg: "params error: symbol invalid", result: {} }));
  expect(await refused.dailyCloses("NOPEUSDT")).toEqual({
    ok: false,
    reason: "Bybit refused /v5/market/kline: params error: symbol invalid (retCode 10001)",
  });
  const missing = client(() => new Response("Not Found", { status: 404 }));
  expect(await missing.dailyCloses("NOPEUSDT")).toEqual({ ok: false, reason: "Bybit answered HTTP 404 for /v5/market/kline" });
  const offline = client(() => {
    throw new TypeError("fetch failed");
  });
  const result = await offline.dailyCloses("BTCUSDT");
  expect(result.ok).toBe(false);
  expect(!result.ok && result.reason).toContain("could not reach Bybit /v5/market/kline");
});

test("a rate-limited request is waited out and retried, and is not a failure", async () => {
  const limited = () => new Response("Too Many Requests", { status: 429 });
  const route = inTurn(limited, limited, candles);
  expect(await client(route).dailyCloses("BTCUSDT")).toEqual(oneClose);
  expect(route.calls).toBe(3);
  expect(waits).toEqual([1000, 2000]); // backoff: 1 s, then 2 s

  const tooMany = () => Response.json({ retCode: 10006, retMsg: "Too many visits!", result: {} }, { headers: { "X-Bapi-Limit-Reset-Timestamp": "1500" } });
  const visits = inTurn(tooMany, candles);
  expect(await client(visits).dailyCloses("BTCUSDT")).toEqual(oneClose);
  expect(waits).toEqual([1500]); // until Bybit's window resets, by its header
});

test("rate limiting that never lets up stops the refresh after about two minutes", async () => {
  const route = inTurn(() => new Response("Too Many Requests", { status: 429 }));
  expect(await client(route).dailyCloses("BTCUSDT")).toEqual({
    ok: false,
    down: true,
    reason: "Bybit rate-limited /v5/market/kline for more than 2 minutes",
  });
  expect(waits.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(120_000);
});

test("a timeout is tried three times before Bybit counts as down", async () => {
  const timeout = () => {
    throw new DOMException("The operation timed out.", "TimeoutError");
  };
  const twice = inTurn(timeout, timeout, candles);
  expect(await client(twice).dailyCloses("BTCUSDT")).toEqual(oneClose);
  expect(waits).toEqual([1000, 2000]);

  const always = inTurn(timeout);
  expect(await client(always).dailyCloses("BTCUSDT")).toEqual({
    ok: false,
    down: true,
    reason: "could not reach Bybit /v5/market/kline: no answer within 10 s",
  });
  expect(always.calls).toBe(3);
});

test("HTTP 403 means Bybit refused access: down at once, never retried", async () => {
  const route = inTurn(() => new Response("Forbidden", { status: 403 }));
  expect(await client(route).universe()).toEqual({
    ok: false,
    down: true,
    reason:
      "Bybit answered HTTP 403 for /v5/market/instruments-info: access refused (too many requests from this IP, or the region is blocked)",
  });
  expect(route.calls).toBe(1);
});

test("request starts are spaced at least minGapMs apart, across requests in flight together", async () => {
  // Four requests asked for at the same moment wait 0, 25, 50 and 75 ms to start.
  const delays: number[] = [];
  const fetchFn = (async () => candles()) as unknown as typeof fetch;
  const market = bybitClient(fetchFn, { sleep: async (ms) => void delays.push(ms), now: () => 0, minGapMs: 25 });
  await Promise.all(["AUSDT", "BUSDT", "CUSDT", "DUSDT"].map((s) => market.dailyCloses(s)));
  expect(delays).toEqual([25, 50, 75]);
});
