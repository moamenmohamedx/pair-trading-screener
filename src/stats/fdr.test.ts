import { test } from "bun:test";
import { benjaminiHochberg } from "./fdr";
import { expectClose, reference } from "../../reference/answers";

test("Benjamini-Hochberg matches statsmodels fdr_bh, with ties and a zero, in the input order", () => {
  const adjusted = benjaminiHochberg(reference.fdr.pValues);
  reference.fdr.adjusted.forEach((expected, i) => expectClose(adjusted[i]!, expected, `adjusted p ${i}`));
});

test("Benjamini-Hochberg across the reference screen's pairs", () => {
  const { pairs } = reference.screen;
  const adjusted = benjaminiHochberg(pairs.map((p) => p.pValue));
  pairs.forEach((p, i) => expectClose(adjusted[i]!, p.pAdjusted, `${p.symbolA}/${p.symbolB} adjusted p`));
});
