// The day: the UTC daily close, matching Bybit's daily candle. The bar still forming is never
// used. Pure and import-free, so both the server and the browser can ask for today's data date.

export const DAY_MS = 86_400_000;

/** The UTC date (YYYY-MM-DD) of a moment. */
export const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The latest fully closed daily candle at `now`: a candle for day D closes at D+1 00:00 UTC. */
export function dataDateAt(now: Date): string {
  return utcDay(now.getTime() - DAY_MS);
}
