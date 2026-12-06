import { expect, test } from "bun:test";
import { formatCount, formatFull, formatHalfLife, formatHedgeRatio, formatPValue, progressText } from "./format";

test("hedge ratios show 4 significant digits as ordinary numbers, never scientific notation", () => {
  expect(formatHedgeRatio(28_416_442.577)).toBe("28,420,000");
  expect(formatHedgeRatio(4.0391e-7)).toBe("0.0000004039");
  expect(formatHedgeRatio(0.08048661)).toBe("0.08049");
  expect(formatHedgeRatio(-1.51262584)).toBe("-1.513");
});

test("p-values show 4 decimals, never scientific notation", () => {
  expect(formatPValue(0.0319)).toBe("0.0319");
  expect(formatPValue(1)).toBe("1.0000");
  expect(formatPValue(0.00005)).toBe("0.0001");
  expect(formatPValue(2.4e-7)).toBe("<0.0001");
  expect(formatPValue(0)).toBe("<0.0001");
});

test("days to half-close show one decimal, or that the gap does not close", () => {
  expect(formatHalfLife(8.7414)).toBe("8.7 days");
  expect(formatHalfLife(null)).toBe("does not close");
});

test("hover values show every stored digit as an ordinary number, never scientific notation", () => {
  expect(formatFull(4.038803363274154e-7)).toBe("0.0000004038803363274154");
  expect(formatFull(-5.6255394554219444e-8)).toBe("-0.000000056255394554219444");
  expect(formatFull(2.4e-21)).toBe("0.0000000000000000000024");
  expect(formatFull(28416442.577)).toBe("28416442.577");
  expect(formatFull(-1.51262584123456)).toBe("-1.51262584123456");
  expect(formatFull(0)).toBe("0");
  for (const x of [4.038803363274154e-7, 1.7e-12, 0.1, 1 / 3]) expect(Number(formatFull(x))).toBe(x);
});

test("counts show thousands separators", () => {
  expect(formatCount(148_785)).toBe("148,785");
  expect(formatCount(0)).toBe("0");
});

test("refresh progress reads as a few plain words with counts", () => {
  expect(progressText({ stage: "listing" })).toBe("Listing coins");
  expect(progressText({ stage: "fetching", done: 212, total: 843 })).toBe("Fetching 212/843 coins");
  expect(progressText({ stage: "testing", done: 52_000, total: 148_785 })).toBe("Testing pairs 52,000/148,785");
  expect(progressText({ stage: "saving" })).toBe("Saving");
});
