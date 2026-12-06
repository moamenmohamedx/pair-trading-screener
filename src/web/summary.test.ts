import { expect, test } from "bun:test";
import type { Screen } from "../server/screen";
import { fixtureRows } from "./fixture";
import { isSetup } from "../stats/score";
import { noSetupsText, rowCountText, screenCounts } from "./summary";

const pairs = fixtureRows(2000);
const screen: Screen = {
  dataDate: "2026-12-05",
  lookback: 180,
  universe: [],
  skipped: [{ symbol: "NEWUSDT", reason: "only 96 of 180 daily closes" }],
  createdAt: "",
  pairsTested: 4950,
  pairs,
};

test("the summary counts setups by the setup rule, Strong pairs, cointegrated pairs and skipped coins", () => {
  const counts = screenCounts(screen);
  expect(counts).toEqual({
    setups: pairs.filter((p) => isSetup({ stretch: p.stretch, label: p.score.label })).length,
    strong: pairs.filter((p) => p.score.label === "Strong").length,
    cointegrated: 2000,
    tested: 4950,
    skipped: 1,
  });
  // The fixture is not degenerate: each count is something, and less than every pair.
  expect(counts.setups).toBeGreaterThan(0);
  expect(counts.setups).toBeLessThan(counts.strong);
  expect(counts.strong).toBeLessThan(counts.cointegrated);
});

test("the row count says how many of how many", () => {
  expect(rowCountText(7, screenCounts(screen))).toBe("Showing 7 of 2,000 cointegrated pairs");
});

test("the no-setups sentence agrees with its count", () => {
  expect(noSetupsText(42)).toBe("42 pairs are Strong but none are stretched past 2.");
  expect(noSetupsText(1)).toBe("1 pair is Strong but it is not stretched past 2.");
  expect(noSetupsText(0)).toBe("No pair is Strong today.");
});
