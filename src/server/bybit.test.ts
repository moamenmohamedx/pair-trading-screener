import { expect, test } from "bun:test";
import { bybitClient } from "./bybit";

// Answers recorded from Bybit's v5 market endpoints, trimmed to a few rows. No network.
type Route = (url: URL) => Response | Promise<Response>;
const client = (route: Route) => bybitClient((async (input: string | URL | Request) => route(new URL(String(input)))) as typeof fetch);
const ok = (result: unknown) => Response.json({ retCode: 0, retMsg: "OK", result });

const instrument = (symbol: string, extra: Record<string, string> = {}) => ({
  symbol,
  contractType: "LinearPerpetual",
  status: "Trading",
  baseCoin: symbol.replace(/USDT$|PERP$/, ""),
  quoteCoin: "USDT",
  symbolType: "",
  ...extra,
});

test("the universe is trading crypto USDT perpetuals across every page, most turnover first", async () => {
  const pages: Record<string, unknown[]> = {
    "": [instrument("BTCUSDT"), instrument("NVDAUSDT", { symbolType: "stock" }), instrument("QQQUSDT", { symbolType: "ETF" })],
    p2: [
      instrument("ETHUSDT"),
      instrument("PEPEUSDT", { symbolType: "innovation" }),
      instrument("OLDUSDT", { status: "Closed" }),
      instrument("ETHPERP", { quoteCoin: "USDC" }),
      instrument("BTCUSDT-26DEC26", { contractType: "LinearFutures" }),
    ],
  };
  const market = client((url) => {
    if (url.pathname === "/v5/market/instruments-info") {
      const cursor = url.searchParams.get("cursor") ?? "";
      return ok({ category: "linear", list: pages[cursor], nextPageCursor: cursor === "" ? "p2" : "" });
    }
    expect(url.pathname).toBe("/v5/market/tickers");
    const turnover = { BTCUSDT: "9000000000.5", ETHUSDT: "12000000000", PEPEUSDT: "800000000", NVDAUSDT: "99999999999" };
    return ok({ category: "linear", list: Object.entries(turnover).map(([symbol, turnover24h]) => ({ symbol, turnover24h })) });
  });
  expect(await market.universe()).toEqual({ ok: true, data: ["ETHUSDT", "BTCUSDT", "PEPEUSDT"] });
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

test("Bybit refusing, an HTTP error and a network error all become a reason, never a throw", async () => {
  const refused = client(() => Response.json({ retCode: 10001, retMsg: "params error: symbol invalid", result: {} }));
  expect(await refused.dailyCloses("NOPEUSDT")).toEqual({
    ok: false,
    reason: "Bybit refused /v5/market/kline: params error: symbol invalid (retCode 10001)",
  });
  const blocked = client(() => new Response("Forbidden", { status: 403 }));
  expect(await blocked.universe()).toEqual({ ok: false, reason: "Bybit answered HTTP 403 for /v5/market/instruments-info" });
  const offline = client(() => {
    throw new TypeError("fetch failed");
  });
  const result = await offline.dailyCloses("BTCUSDT");
  expect(result.ok).toBe(false);
  expect(!result.ok && result.reason).toContain("could not reach Bybit /v5/market/kline");
});
