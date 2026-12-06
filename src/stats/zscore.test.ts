import { test } from "bun:test";
import { stretch } from "./zscore";
import { expectClose, reference } from "../../reference/answers";

for (const c of reference.cases) {
  test(`stretch matches the reference z-score: ${c.name}`, () => {
    expectClose(stretch(c.a, c.b, c.beta), c.stretch, "stretch");
  });
}
