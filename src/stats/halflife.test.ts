import { expect, test } from "bun:test";
import { halfLife } from "./halflife";
import { expectClose, reference } from "../../reference/answers";

for (const c of reference.cases) {
  test(`days to half-close matches the reference: ${c.name}`, () => {
    const hl = halfLife(c.a, c.b, c.beta);
    if (c.halfLife === null) expect(hl).toBeNull();
    else expectClose(hl!, c.halfLife, "half-life");
  });
}

test("a spread that does not revert has no half-life", () => {
  const { a, b, beta } = reference.noReversion;
  expect(halfLife(a, b, beta)).toBeNull();
});

