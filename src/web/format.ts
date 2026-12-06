// Display-only rounding (the stored value is shown in full on hover).

const fourDigits = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });

/**
 * A hedge ratio to 4 significant digits, written out as an ordinary number: β spans many
 * orders of magnitude (about 28,000,000 for BTC against a sub-cent coin, 0.0000004 the other
 * way round), and scientific notation like 2.842e+7 is unreadable to the owner.
 */
export function formatHedgeRatio(beta: number): string {
  return fourDigits.format(beta);
}
