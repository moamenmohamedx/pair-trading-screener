// Display-only rounding (the stored value is shown in full on hover), and the plain-English
// words the screen uses for its values. The interface describes a pair; it never tells the
// owner to trade (wording.test.ts).
import type { Progress } from "../server/screen";
import type { Score } from "../stats/score";
import { SETUP_MIN_STRETCH } from "../stats/score";

const fourDigits = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });

/**
 * A hedge ratio to 4 significant digits, written out as an ordinary number: β spans many
 * orders of magnitude (about 28,000,000 for BTC against a sub-cent coin, 0.0000004 the other
 * way round), and scientific notation like 2.842e+7 is unreadable to the owner.
 */
export function formatHedgeRatio(beta: number): string {
  return fourDigits.format(beta);
}

/** A p-value to 4 decimals, "<0.0001" below that: never scientific notation. */
export function formatPValue(p: number): string {
  return p < 0.00005 ? "<0.0001" : p.toFixed(4);
}

/** Days to half-close to one decimal ("9 days", not "9.0"), or that the gap does not close. */
export function formatHalfLife(days: number | null): string {
  if (days === null) return "does not close";
  const shown = Number(days.toFixed(1));
  return `${shown} ${shown === 1 ? "day" : "days"}`;
}

/**
 * The full stored value for a hover, written as an ordinary decimal: every digit of the
 * shortest form that reads back as the same number (String's digits), never scientific
 * notation such as 4.038803363274154e-7.
 */
export function formatFull(x: number): string {
  const digits = Math.max(1, String(Math.abs(x)).split("e")[0]!.replace(".", "").replace(/^0+/, "").length);
  return fullFormat(digits).format(x);
}

// One formatter per digit count (at most 17): building a formatter is slow, and every row in
// view formats its hover values.
const fullFormats = new Map<number, Intl.NumberFormat>();
function fullFormat(digits: number): Intl.NumberFormat {
  let format = fullFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat("en-US", { maximumSignificantDigits: digits, useGrouping: false });
    fullFormats.set(digits, format);
  }
  return format;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A data date (YYYY-MM-DD, UTC) as "5 Dec 2026". */
export function formatDate(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${date} ${MONTHS[month! - 1]} ${year}`;
}

/** A symbol without its quote currency: "ETHUSDT" -> "ETH". */
export const baseSymbol = (symbol: string) => symbol.replace(/USDT$/, "");

/** A pair as "ETH / BTC". */
export function formatPair(symbolA: string, symbolB: string): string {
  return `${baseSymbol(symbolA)} / ${baseSymbol(symbolB)}`;
}

/** Stretch, signed, two decimals, with a true minus sign: "+2.41", "−1.20". */
export function formatStretch(z: number): string {
  return `${z < 0 ? "−" : "+"}${Math.abs(z).toFixed(2)}`;
}

/** The scale the stretch bar draws on: −4 to +4. */
const STRETCH_SCALE = 4;

/** The stretch bar's length, 0 to 1 of half the bar, clamped at the scale's ends. */
export function stretchBar(z: number): number {
  return Math.min(Math.abs(z), STRETCH_SCALE) / STRETCH_SCALE;
}

/** What the stretch means, in plain English: "ETH is unusually expensive against BTC". */
export function stretchSentence({ symbolA, symbolB, stretch }: { symbolA: string; symbolB: string; stretch: number }): string {
  const how = Math.abs(stretch) >= SETUP_MIN_STRETCH ? "unusually " : "";
  const side = stretch < 0 ? "cheap" : "expensive";
  return `${baseSymbol(symbolA)} is ${how}${side} against ${baseSymbol(symbolB)}`;
}

/** A test statistic to 3 decimals. */
export function formatStat(x: number): string {
  return x.toFixed(3);
}

/** The four checks a score adds up (score.ts), in plain English. */
export const CHECKS = [
  {
    key: "real",
    name: "Real",
    max: 4,
    hint: "4 if the link still holds after allowing for every pair tested, 2 if it holds only for this pair alone, 0 if it looks like luck.",
  },
  { key: "held", name: "Held", max: 2, hint: "One point for each half of the window in which the link held on its own." },
  {
    key: "speed",
    name: "Speed",
    max: 2,
    hint: "2 if the gap usually closes halfway in 3 to 20 days, 1 if in 1 to 30 days, 0 if slower or never.",
  },
  {
    key: "steady",
    name: "Steady hedge",
    max: 2,
    hint: "One point for each half of the window whose hedge ratio stayed within 25% of the whole window's.",
  },
] as const;

/** Each check with the points this score got for it. */
export function checkLines(score: Score) {
  return CHECKS.map((c) => ({ ...c, points: score[c.key] }));
}

/** A count with thousands separators: 148,785. */
export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

/** Where a running refresh is, in a few words for the Refresh button. */
export function progressText(p: Progress): string {
  switch (p.stage) {
    case "listing":
      return "Listing coins";
    case "fetching":
      return `Fetching ${formatCount(p.done)}/${formatCount(p.total)} coins`;
    case "testing":
      return `Testing pairs ${formatCount(p.done)}/${formatCount(p.total)}`;
    case "saving":
      return "Saving";
  }
}

/** How far a running refresh is, 0 to 1, while it counts coins or pairs; null between stages. */
export function progressShare(p: Progress): number | null {
  return p.stage === "fetching" || p.stage === "testing" ? (p.total === 0 ? 0 : p.done / p.total) : null;
}

/**
 * Why a refresh failed, in one plain sentence, from the server's reason. The server words its
 * reasons in bybit.ts and screen.ts; the raw reason stays available as a hover.
 */
export function refreshFailedText(reason: string): string {
  if (reason.startsWith("could not reach Bybit")) return "Bybit did not answer.";
  if (reason.includes("HTTP 403")) return "Bybit refused this computer: too many requests from this IP address, or the region is blocked.";
  if (reason.startsWith("Bybit rate-limited")) return "Bybit kept asking the app to slow down, so the refresh stopped.";
  if (/^Bybit answered HTTP 5\d\d/.test(reason)) return "Bybit had a server error.";
  if (reason.startsWith("Bybit")) return "Bybit turned down a request.";
  if (reason.startsWith("fewer than 2 coins")) return "Too few coins have a full window of daily closes to test any pair.";
  return "The refresh stopped on an unexpected error.";
}
