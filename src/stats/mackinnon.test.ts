import { test } from "bun:test";
import { mackinnonPValue } from "./mackinnon";
import { expectClose, reference } from "../../reference/answers";

test("p-value matches statsmodels mackinnonp across both tails and both polynomials", () => {
  for (const { stat, pValue } of reference.mackinnon) expectClose(mackinnonPValue(stat), pValue, `p at ${stat}`);
});
