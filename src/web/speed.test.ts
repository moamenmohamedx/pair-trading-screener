// With 10,000 rows, search, the Setups toggle and sorting each work out the table's rows well
// within 50 ms (design.md "Speed check"); virtualisation keeps what React draws to the rows in view.
import { expect, test } from "bun:test";
import { filterRows, NO_FILTERS, SETUPS, sortRows, withSetups, type Filters, type Sort } from "./filter";
import { fixtureRows } from "./fixture";

const pairs = fixtureRows(10_000);
const BUDGET_MS = 50;

/** The slowest of a few runs, after one to warm up. */
const timed = (run: () => unknown) => {
  run();
  let worst = 0;
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    run();
    worst = Math.max(worst, performance.now() - start);
  }
  return worst;
};
const rowsFor = (f: Filters, s: Sort) => () => sortRows(filterRows(pairs, f), s);

test("10,000 rows: typing a coin search updates within 50 ms", () => {
  expect(pairs).toHaveLength(10_000);
  expect(timed(rowsFor({ ...NO_FILTERS, coin: "c0" }, SETUPS.sort))).toBeLessThan(BUDGET_MS);
});

test("10,000 rows: toggling Setups updates within 50 ms", () => {
  expect(timed(rowsFor(withSetups(NO_FILTERS, true), SETUPS.sort))).toBeLessThan(BUDGET_MS);
});

test("10,000 rows: sorting on stretch, score or pair updates within 50 ms", () => {
  for (const key of ["stretch", "score", "pair"] as const) {
    expect(timed(rowsFor(NO_FILTERS, { key, dir: "asc" }))).toBeLessThan(BUDGET_MS);
  }
});
