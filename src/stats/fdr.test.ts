import { test } from "bun:test";
import { benjaminiHochberg } from "./fdr";
import { expectClose, reference } from "../../reference/answers";

test("Benjamini-Hochberg matches statsmodels fdr_bh, with ties and a zero, in the input order", () => {
  const adjusted = benjaminiHochberg(reference.fdr.pValues);
  reference.fdr.adjusted.forEach((expected, i) => expectClose(adjusted[i]!, expected, `adjusted p ${i}`));
});

