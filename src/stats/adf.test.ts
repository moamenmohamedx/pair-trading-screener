import { expect, test } from "bun:test";
import { adfStatistic } from "./adf";
import { expectClose, reference } from "../../reference/answers";

for (const c of reference.cases) {
  test(`ADF statistic and AIC lag match statsmodels adfuller: ${c.name}`, () => {
    const adf = adfStatistic(c.residuals);
    expect(adf.usedLag).toBe(c.usedLag);
    expectClose(adf.stat, c.stat, "stat");
  });
}
