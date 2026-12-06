import { expect, test } from "bun:test";
import { formatHedgeRatio } from "./format";

test("hedge ratios show 4 significant digits as ordinary numbers, never scientific notation", () => {
  expect(formatHedgeRatio(28_416_442.577)).toBe("28,420,000");
  expect(formatHedgeRatio(4.0391e-7)).toBe("0.0000004039");
  expect(formatHedgeRatio(0.08048661)).toBe("0.08049");
  expect(formatHedgeRatio(-1.51262584)).toBe("-1.513");
});
