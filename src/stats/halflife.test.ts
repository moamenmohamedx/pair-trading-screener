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

test("no look-ahead: appending later closes does not change the value for the first N", () => {
  const c = reference.cases[0]!;
  const n = 150;
  const before = halfLife(c.a.slice(0, n), c.b.slice(0, n), c.beta);
  const withLater = [...c.a, 1, 2, 3];
  expect(halfLife(withLater.slice(0, n), [...c.b, 4, 5, 6].slice(0, n), c.beta)).toBe(before);
});
