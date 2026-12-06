import { expect, test } from "bun:test";
import { hedgeRatio } from "./ols";
import { expectClose, reference } from "../../reference/answers";

for (const c of reference.cases) {
  test(`hedge ratio matches statsmodels OLS: ${c.name}`, () => {
    const fit = hedgeRatio(c.a, c.b);
    expectClose(fit.beta, c.beta, "beta");
    expectClose(fit.alpha, c.alpha, "alpha");
    expect(fit.residuals.length).toBe(c.residuals.length);
    fit.residuals.forEach((e, i) => expectClose(e, c.residuals[i]!, `residual ${i}`));
  });
}
