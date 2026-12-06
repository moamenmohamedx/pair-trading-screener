// The Bybit market-data client: public v5 market endpoints only, no key, no account.
// Every call returns data or a failure with a reason; nothing here throws into a route.
//
// Rate limits: Bybit allows 600 requests per 5 s per IP and answers more with HTTP 403 and a
// ban of at least 10 minutes. Request starts are spaced `minGapMs` apart across the whole
// client (40 a second by default), far under that. A rate-limited answer (HTTP 429 or retCode
// 10006) is waited out and retried, and is not a failure.

/**
 * Data, or why not. `down` means Bybit could not be reached or refused access as a whole, so
 * nothing else will work either; a failure without it belongs to the one symbol asked for.
 */
export type Fetched<T> = { ok: true; data: T } | { ok: false; reason: string; down?: true };

/** One daily candle's close. `day` is the candle's UTC start date (how Bybit and TradingView label it). */
export interface DailyClose {
  day: string;
  close: number;
}

export interface MarketData {
  /** Every crypto USDT perpetual that is trading, in alphabetical order. */
  universe(): Promise<Fetched<string[]>>;
  /**
   * The latest daily candles, oldest first, from day `since` (YYYY-MM-DD) on when it is given.
   * The newest may still be forming.
   */
  dailyCloses(symbol: string, since?: string): Promise<Fetched<DailyClose[]>>;
}

const BASE = "https://api.bybit.com";
const TIMEOUT_MS = 10_000;
// A network error, a timeout or a 5xx is tried this many times, waiting 1 s and then 2 s between.
const ATTEMPTS = 3;
// Rate limiting is waited out with backoff from 1 s up to 30 s, for this long in total.
const RATE_LIMIT_PATIENCE_MS = 120_000;
const MAX_BACKOFF_MS = 30_000;
// The universe is crypto only (owner decision, 6 Dec 2026). Bybit tags stock, ETF, commodity and
// forex perpetuals with a symbolType; crypto has none or "innovation".
const CRYPTO_SYMBOL_TYPES = new Set(["", "innovation"]);

interface Instrument {
  symbol: string;
  contractType: string;
  status: string;
  quoteCoin: string;
  symbolType?: string;
}

/** One answer from Bybit: final, or worth asking again (`limited` after `waitMs`, `transient` after backoff). */
type Answer<T> = Fetched<T> | { ok: false; reason: string; retry: "limited"; waitMs?: number } | { ok: false; reason: string; retry: "transient" };

export function bybitClient(
  fetchFn: typeof fetch = fetch,
  { sleep = (ms: number) => Bun.sleep(ms), now = Date.now, minGapMs = 25 } = {},
): MarketData {
  // The earliest time the next request may start, shared by every request this client makes.
  let nextStart = 0;
  async function pace() {
    const at = now();
    const start = Math.max(at, nextStart);
    nextStart = start + minGapMs;
    if (start > at) await sleep(start - at);
  }

  async function ask<T>(url: string, path: string): Promise<Answer<T>> {
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.status === 429) return { ok: false, reason: `Bybit rate-limited ${path}`, retry: "limited", waitMs: resetIn(res) };
      if (res.status === 403) {
        return {
          ok: false,
          down: true,
          reason: `Bybit answered HTTP 403 for ${path}: access refused (too many requests from this IP, or the region is blocked)`,
        };
      }
      if (res.status >= 500) return { ok: false, reason: `Bybit answered HTTP ${res.status} for ${path}`, retry: "transient" };
      if (!res.ok) return { ok: false, reason: `Bybit answered HTTP ${res.status} for ${path}` };
      const body = (await res.json()) as { retCode?: number; retMsg?: string; result?: T };
      if (body.retCode === 10006) return { ok: false, reason: `Bybit rate-limited ${path}`, retry: "limited", waitMs: resetIn(res) };
      if (body.retCode !== 0 || body.result === undefined) {
        return { ok: false, reason: `Bybit refused ${path}: ${body.retMsg ?? "no result"} (retCode ${body.retCode})` };
      }
      return { ok: true, data: body.result };
    } catch (err) {
      const why = err instanceof Error && err.name === "TimeoutError" ? `no answer within ${TIMEOUT_MS / 1000} s` : String(err);
      return { ok: false, reason: `could not reach Bybit ${path}: ${why}`, retry: "transient" };
    }
  }

  // How long until Bybit's rate-limit window resets, when it says.
  function resetIn(res: Response): number | undefined {
    const at = Number(res.headers.get("X-Bapi-Limit-Reset-Timestamp"));
    return at > 0 ? Math.min(Math.max(at - now(), 100), MAX_BACKOFF_MS) : undefined;
  }

  // GET a v5 market endpoint and return its `result`, or why it failed.
  async function get<T>(path: string, params: Record<string, string>): Promise<Fetched<T>> {
    const url = `${BASE}${path}?${new URLSearchParams(params)}`;
    let attempts = 0;
    let limitedMs = 0;
    let backoffMs = 1000;
    for (;;) {
      await pace();
      const answer = await ask<T>(url, path);
      if (answer.ok || !("retry" in answer)) return answer;
      if (answer.retry === "limited") {
        if (limitedMs >= RATE_LIMIT_PATIENCE_MS) {
          return { ok: false, down: true, reason: `${answer.reason} for more than ${RATE_LIMIT_PATIENCE_MS / 60_000} minutes` };
        }
        const waitMs = answer.waitMs ?? backoffMs;
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        limitedMs += waitMs;
        await sleep(waitMs);
      } else {
        if (++attempts === ATTEMPTS) return { ok: false, down: true, reason: answer.reason };
        await sleep(1000 * 2 ** (attempts - 1));
      }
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

      const symbols = instruments
        .filter(
          (i) =>
            i.contractType === "LinearPerpetual" &&
            i.quoteCoin === "USDT" &&
            i.status === "Trading" &&
            CRYPTO_SYMBOL_TYPES.has(i.symbolType ?? ""),
        )
        .map((i) => i.symbol)
        .sort();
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
