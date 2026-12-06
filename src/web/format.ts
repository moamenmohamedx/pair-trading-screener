// Display-only rounding (the stored value is shown in full on hover).
import type { Progress } from "../server/screen";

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

/** Days to half-close to one decimal, or that the gap does not close. */
export function formatHalfLife(days: number | null): string {
  return days === null ? "does not close" : `${days.toFixed(1)} days`;
}

/**
 * The full stored value for a hover, written as an ordinary decimal: every digit of the
 * shortest form that reads back as the same number (String's digits), never scientific
 * notation such as 4.038803363274154e-7.
 */
export function formatFull(x: number): string {
  const digits = String(Math.abs(x)).split("e")[0]!.replace(".", "").replace(/^0+/, "").length;
  return new Intl.NumberFormat("en-US", { maximumSignificantDigits: Math.max(1, digits), useGrouping: false }).format(x);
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
