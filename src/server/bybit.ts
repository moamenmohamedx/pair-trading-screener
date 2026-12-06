// The Bybit market-data client: public v5 market endpoints only, no key, no account.
// Every call returns data or a failure with a reason; nothing here throws into a route.

export type Fetched<T> = { ok: true; data: T } | { ok: false; reason: string };

/** One daily candle's close. `day` is the candle's UTC start date (how Bybit and TradingView label it). */
export interface DailyClose {
  day: string;
  close: number;
}

export interface MarketData {
  /** Crypto USDT perpetuals that are trading, most 24-hour turnover first. */
  universe(): Promise<Fetched<string[]>>;
  /**
   * The latest daily candles, oldest first, from day `since` (YYYY-MM-DD) on when it is given.
   * The newest may still be forming.
   */
  dailyCloses(symbol: string, since?: string): Promise<Fetched<DailyClose[]>>;
}

const BASE = "https://api.bybit.com";
const TIMEOUT_MS = 10_000;
// Bybit tags stock, ETF, commodity and forex perpetuals with a symbolType; crypto has none or "innovation".
const CRYPTO_SYMBOL_TYPES = new Set(["", "innovation"]);

interface Instrument {
  symbol: string;
  contractType: string;
  status: string;
  quoteCoin: string;
  symbolType?: string;
}
interface Ticker {
  symbol: string;
  turnover24h: string;
}

export function bybitClient(fetchFn: typeof fetch = fetch): MarketData {
  // GET a v5 market endpoint and return its `result`, or why it failed.
  async function get<T>(path: string, params: Record<string, string>): Promise<Fetched<T>> {
    const url = `${BASE}${path}?${new URLSearchParams(params)}`;
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) return { ok: false, reason: `Bybit answered HTTP ${res.status} for ${path}` };
      const body = (await res.json()) as { retCode?: number; retMsg?: string; result?: T };
      if (body.retCode !== 0 || body.result === undefined) {
        return { ok: false, reason: `Bybit refused ${path}: ${body.retMsg ?? "no result"} (retCode ${body.retCode})` };
      }
      return { ok: true, data: body.result };
    } catch (err) {
      const why = err instanceof Error && err.name === "TimeoutError" ? `no answer within ${TIMEOUT_MS / 1000} s` : String(err);
      return { ok: false, reason: `could not reach Bybit ${path}: ${why}` };
    }
  }

  return {
    async universe() {
      const instruments: Instrument[] = [];
      let cursor = "";
      do {
        const page = await get<{ list: Instrument[]; nextPageCursor?: string }>("/v5/market/instruments-info", {
          category: "linear",
          limit: "1000",
          ...(cursor ? { cursor } : {}),
        });
        if (!page.ok) return page;
        instruments.push(...page.data.list);
        cursor = page.data.nextPageCursor ?? "";
      } while (cursor);

      const tickers = await get<{ list: Ticker[] }>("/v5/market/tickers", { category: "linear" });
      if (!tickers.ok) return tickers;
      const turnover = new Map(tickers.data.list.map((t) => [t.symbol, Number(t.turnover24h)]));

      const symbols = instruments
        .filter(
          (i) =>
            i.contractType === "LinearPerpetual" &&
            i.quoteCoin === "USDT" &&
            i.status === "Trading" &&
            CRYPTO_SYMBOL_TYPES.has(i.symbolType ?? "") &&
            Number.isFinite(turnover.get(i.symbol)),
        )
        .map((i) => i.symbol)
        .sort((x, y) => turnover.get(y)! - turnover.get(x)!);
      return { ok: true, data: symbols };
    },

    async dailyCloses(symbol, since) {
      // 200 candles cover the 180-day window from any `since` inside it.
      const kline = await get<{ list: string[][] }>("/v5/market/kline", {
        category: "linear",
        symbol,
        interval: "D",
        limit: "200",
        ...(since ? { start: String(Date.parse(since)) } : {}),
      });
      if (!kline.ok) return kline;
      // Each row is [startMs, open, high, low, close, volume, turnover] as strings, newest first.
      const closes: DailyClose[] = [];
      for (const [start, , , , close] of kline.data.list) {
        const startMs = Number(start);
        const value = Number(close);
        if (!Number.isFinite(startMs) || !(value > 0)) {
          return { ok: false, reason: `Bybit sent an unreadable daily candle for ${symbol}` };
        }
        closes.push({ day: new Date(startMs).toISOString().slice(0, 10), close: value });
      }
      return { ok: true, data: closes.reverse() };
    },
  };
}
