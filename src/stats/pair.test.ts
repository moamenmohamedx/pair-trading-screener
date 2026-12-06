import { test } from "bun:test";
import { analysePair } from "./pair";
import { expectClose, reference } from "../../reference/answers";

for (const c of reference.cases) {
  test(`each half's p-value and beta match statsmodels coint and OLS: ${c.name}`, () => {
    const { halves } = analysePair(c.a, c.b);
    halves.forEach((h, i) => {
      expectClose(h.pValue, c.halves[i]!.pValue, `half ${i + 1} p-value`);
      expectClose(h.beta, c.halves[i]!.beta, `half ${i + 1} beta`);
    });
  });
}

