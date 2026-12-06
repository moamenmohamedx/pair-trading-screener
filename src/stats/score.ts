// Relationship score (0-10), the sum of four checks (PRD "Relationship score"). The window's
// halves are its first floor(n / 2) closes and the rest; each half has its own Engle-Granger
// test, which gives its raw p-value and its beta.
//   real:   4 if the adjusted p-value < 0.05; else 2 if the raw p-value < 0.05; else 0.
//   held:   1 point for each half whose raw p-value < 0.05.
//   speed:  0 if the spread does not revert (half-life null); else 2 if 3 <= half-life <= 20;
//           else 1 if 1 <= half-life <= 30; else 0.
//   steady: 1 point for each half whose beta has the same sign as the full-window beta and
//           |beta_half - beta| <= 0.25 * |beta|.
// Label: Strong if the score >= 8 and real = 4; Weak if the score <= 4; otherwise Moderate
// (5 to 7, or 8 or more without the 4 real points).
// Setup: |stretch| >= 2 and label Strong.
//
// A pair with the 4 real points (adjusted p-value < 0.05) is a cointegrated pair: exactly these
// pairs are listed on the screen, so the server reads them back by `real === LINK_REAL`.
//
// This module owns these cut-offs. The UI and `bun run stats` import them, so it must stay
// free of server imports.

export const LABELS = ["Strong", "Moderate", "Weak"] as const;
export type Label = (typeof LABELS)[number];

export const SETUP_MIN_STRETCH = 2;

export interface Half {
  pValue: number;
  beta: number;
}

export interface ScoreInput {
  pValue: number;
  pAdjusted: number;
  beta: number;
  halves: readonly [Half, Half];
  halfLife: number | null;
}

export interface Score {
  real: number;
  held: number;
  speed: number;
  steady: number;
  total: number;
  label: Label;
}

const SIGNIFICANT = 0.05;
/** The points on "is the link real" when the adjusted p-value is below 0.05: the listed, cointegrated pairs. */
export const LINK_REAL = 4;

export function relationshipScore({ pValue, pAdjusted, beta, halves, halfLife }: ScoreInput): Score {
  const real = pAdjusted < SIGNIFICANT ? LINK_REAL : pValue < SIGNIFICANT ? 2 : 0;
  const held = halves.filter((h) => h.pValue < SIGNIFICANT).length;
  const speed =
    halfLife === null ? 0 : halfLife >= 3 && halfLife <= 20 ? 2 : halfLife >= 1 && halfLife <= 30 ? 1 : 0;
  const steady = halves.filter(
    (h) => Math.sign(h.beta) === Math.sign(beta) && Math.abs(h.beta - beta) <= 0.25 * Math.abs(beta),
  ).length;
  const total = real + held + speed + steady;
  const label: Label = total >= 8 && real === LINK_REAL ? "Strong" : total <= 4 ? "Weak" : "Moderate";
  return { real, held, speed, steady, total, label };
}

export function isSetup({ stretch, label }: { stretch: number; label: Label }): boolean {
  return Math.abs(stretch) >= SETUP_MIN_STRETCH && label === "Strong";
}
