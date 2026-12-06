// A fake Bybit for tests: fixed closes, no network. Tests never call Bybit.
import type { MarketData } from "./bybit";

/**
 * A coin's closes (oldest first, the last one on `lastDay`), the reason its fetch fails, or
 * `{ down }`: Bybit itself is unreachable when this coin is asked for.
 */
export type FakeCoin = number[] | string | { down: string };

/** Every `dailyCloses` call the fake answered, in order. */
export type FetchLog = { symbol: string; since: string | undefined }[];

export function fakeMarket(
  universe: string[] | string,
  coins: Record<string, FakeCoin>,
  lastDay: string,
  calls: FetchLog = [],
): MarketData {
  const lastMs = Date.parse(lastDay);
  return {
    async universe() {
      return typeof universe === "string" ? { ok: false, reason: universe } : { ok: true, data: universe };
    },
    async dailyCloses(symbol, since) {
      calls.push({ symbol, since });
      const coin = coins[symbol];
      if (coin === undefined) throw new Error(`the fake has no coin ${symbol}`);
      if (typeof coin === "string") return { ok: false, reason: coin };
      if (!Array.isArray(coin)) return { ok: false, reason: coin.down, down: true };
      const data = coin.map((close, i) => ({
        day: new Date(lastMs - (coin.length - 1 - i) * 86_400_000).toISOString().slice(0, 10),
        close,
      }));
      return { ok: true, data: data.filter((c) => since === undefined || c.day >= since) };
    },
  };
}

/** A positive price-like random walk, the same for the same seed. */
export function walk(seed: number, length: number, start = 100): number[] {
  let state = seed;
  let price = start;
  return Array.from({ length }, () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    price += state / 2147483648 - 0.5;
    return price;
  });
}
