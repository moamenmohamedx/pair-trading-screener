import { expect, test } from "bun:test";
import { formatHalfLife, formatHedgeRatio, formatPValue } from "./format";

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
