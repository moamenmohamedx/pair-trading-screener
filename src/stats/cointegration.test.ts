import { expect, test } from "bun:test";
import { engleGranger } from "./cointegration";
import { expectClose, reference } from "../../reference/answers";

for (const c of reference.cases) {
  test(`Engle-Granger matches statsmodels coint: ${c.name}`, () => {
    const eg = engleGranger(c.a, c.b);
    expectClose(eg.beta, c.beta, "beta");
    expectClose(eg.stat, c.stat, "stat");
    expectClose(eg.pValue, c.pValue, "p-value");
    expect(eg.usedLag).toBe(c.usedLag);
    expect(eg.cointegrated).toBe(c.cointegrated);
  });
}

test("perfectly colinear series give statistic -infinity and p-value 0, as coint does", () => {
  const b = reference.cases[0]!.b;
  const eg = engleGranger(b.map((x) => 1 + 2 * x), b);
  expect(eg.stat).toBe(-Infinity);
  expect(eg.pValue).toBe(0);
});
