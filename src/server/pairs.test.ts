import { expect, test } from "bun:test";
import { expectClose, reference } from "../../reference/answers";
import { analyseEveryPair } from "./pairs";

test("pairs shared across several workers come back in order, each with its own pair's reference p-value", async () => {
  const { closes, pairs } = reference.fdrScreen;
  const symbols = Object.keys(closes).sort();
  // 7 workers: 1,035 pairs do not split evenly, so every slice boundary is exercised.
  const done: number[] = [];
  const analysed = await analyseEveryPair(
    symbols,
    symbols.map((s) => closes[s]!),
    { workers: 7, onProgress: (n) => done.push(n) },
  );
  expect(analysed.map((p) => [p.symbolA, p.symbolB])).toEqual(pairs.map((p) => [p.symbolA, p.symbolB]));
  analysed.forEach((p, k) => expectClose(p.pValue, pairs[k]!.pValue, `${p.symbolA}/${p.symbolB} p-value`));
  expect(done.at(-1)).toBe(1035);
}, 60_000);
