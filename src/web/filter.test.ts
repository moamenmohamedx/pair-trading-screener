import { expect, test } from "bun:test";
import type { PairRow } from "../server/screen";
import { isSetup, type Label } from "../stats/score";
import { activeChips, filterRows, NO_FILTERS, removeChip, SETUPS, setupsOn, sortRows, withSetups, type SortKey } from "./filter";

const row = (symbolA: string, symbolB: string, stretch: number, total: number, label: Label, halfLife: number | null): PairRow => ({
  symbolA,
  symbolB,
  stretch,
  alpha: 0,
  beta: total / 10,
  stat: -2,
  pValue: 0.5 / (total + 1),
  pAdjusted: 1 / (total + 1),
  cointegrated: false,
  usedLag: 0,
  halfLife,
  halves: [
    { pValue: 0.01, beta: 1 },
    { pValue: 0.01, beta: 1 },
  ],
  score: { real: total >= 8 ? 4 : 2, held: total % 3, speed: total % 2, steady: 1, total, label },
});
// As the server sends them: largest |stretch| first.
const pairs = [
  row("BTCUSDT", "ETHUSDT", -3.1, 6, "Moderate", 12),
  row("ADAUSDT", "SOLUSDT", 2.4, 9, "Strong", 5),
  row("DOGEUSDT", "XRPUSDT", -2.0, 10, "Strong", null),
  row("ETHUSDT", "XRPUSDT", 1.2, 8, "Strong", 2.5),
  row("LTCUSDT", "TRXUSDT", 0.4, 3, "Weak", 40),
];
const names = (rows: PairRow[]) => rows.map((p) => `${p.symbolA}/${p.symbolB}`);
const only = (f: Partial<typeof NO_FILTERS>) => names(filterRows(pairs, { ...NO_FILTERS, ...f }));

test("no filter shows every pair in the server's order", () => {
  expect(filterRows(pairs, NO_FILTERS)).toEqual(pairs);
});

test("minimum stretch compares |stretch|, so a negative stretch passes on its size", () => {
  expect(only({ minStretch: "2.4" })).toEqual(["BTCUSDT/ETHUSDT", "ADAUSDT/SOLUSDT"]);
  expect(only({ minStretch: "3" })).toEqual(["BTCUSDT/ETHUSDT"]);
});

test("minimum score and label", () => {
  expect(only({ minScore: "9" })).toEqual(["ADAUSDT/SOLUSDT", "DOGEUSDT/XRPUSDT"]);
  expect(only({ label: "Weak" })).toEqual(["LTCUSDT/TRXUSDT"]);
  expect(only({ label: "Strong", minScore: "9" })).toEqual(["ADAUSDT/SOLUSDT", "DOGEUSDT/XRPUSDT"]);
});

test("days to half-close range includes its ends and leaves out a spread that does not close", () => {
  expect(only({ minHalfLife: "5", maxHalfLife: "12" })).toEqual(["BTCUSDT/ETHUSDT", "ADAUSDT/SOLUSDT"]);
  expect(only({ maxHalfLife: "5" })).toEqual(["ADAUSDT/SOLUSDT", "ETHUSDT/XRPUSDT"]);
  expect(only({ minHalfLife: "13" })).toEqual(["LTCUSDT/TRXUSDT"]);
});

test("coin search matches either symbol, ignoring case and spaces", () => {
  expect(only({ coin: " eth " })).toEqual(["BTCUSDT/ETHUSDT", "ETHUSDT/XRPUSDT"]);
  expect(only({ coin: "xrp", minStretch: "2" })).toEqual(["DOGEUSDT/XRPUSDT"]);
});

test("stretch sorts by its size, either sign", () => {
  expect(names(sortRows(pairs, { key: "stretch", dir: "asc" }))).toEqual(names([...pairs].reverse()));
});

test("a pair with no half-life sorts last in both directions", () => {
  const asc = names(sortRows(pairs, { key: "halfLife", dir: "asc" }));
  const desc = names(sortRows(pairs, { key: "halfLife", dir: "desc" }));
  expect(asc).toEqual(["ETHUSDT/XRPUSDT", "ADAUSDT/SOLUSDT", "BTCUSDT/ETHUSDT", "LTCUSDT/TRXUSDT", "DOGEUSDT/XRPUSDT"]);
  expect(desc).toEqual(["LTCUSDT/TRXUSDT", "BTCUSDT/ETHUSDT", "ADAUSDT/SOLUSDT", "ETHUSDT/XRPUSDT", "DOGEUSDT/XRPUSDT"]);
});

test("columns sort both ways on their own values", () => {
  const first = (key: SortKey, dir: "asc" | "desc") => names(sortRows(pairs, { key, dir }))[0];
  expect(first("pair", "asc")).toBe("ADAUSDT/SOLUSDT");
  expect(first("pair", "desc")).toBe("LTCUSDT/TRXUSDT");
  expect(first("label", "asc")).toBe("LTCUSDT/TRXUSDT");
  expect(first("score", "desc")).toBe("DOGEUSDT/XRPUSDT");
  expect(first("real", "asc")).toBe("BTCUSDT/ETHUSDT");
  expect(first("held", "desc")).toBe("ETHUSDT/XRPUSDT");
  expect(first("speed", "desc")).toBe("ADAUSDT/SOLUSDT");
  expect(first("pAdjusted", "asc")).toBe("DOGEUSDT/XRPUSDT");
  expect(first("beta", "asc")).toBe("LTCUSDT/TRXUSDT");
  // Equal values keep the order they came in.
  expect(names(sortRows(pairs, { key: "steady", dir: "desc" }))).toEqual(names(pairs));
});

// The less stretched setup has the higher score, so a Setups list in score order would fail.
test("Setups shows only setups, most stretched first", () => {
  const shown = sortRows(filterRows(pairs, SETUPS.filters), SETUPS.sort);
  expect(names(shown)).toEqual(["ADAUSDT/SOLUSDT", "DOGEUSDT/XRPUSDT"]);
  expect(shown.every((p) => isSetup({ stretch: p.stretch, label: p.score.label }))).toBe(true);
  expect(pairs.filter((p) => isSetup({ stretch: p.stretch, label: p.score.label }))).toHaveLength(shown.length);
});

test("Setups is on only while both of its filters are set; the toggle keeps every other filter", () => {
  expect(setupsOn(NO_FILTERS)).toBe(false);
  expect(setupsOn(SETUPS.filters)).toBe(true);
  const on = withSetups({ ...NO_FILTERS, coin: "eth", minScore: "9" }, true);
  expect(on).toEqual({ ...SETUPS.filters, coin: "eth", minScore: "9" });
  expect(setupsOn(on)).toBe(true);
  expect(withSetups(on, false)).toEqual({ ...NO_FILTERS, coin: "eth", minScore: "9" });
  expect(setupsOn({ ...SETUPS.filters, minStretch: "2.5" })).toBe(false);
});

test("active filters read as chips in plain English, Setups as one chip", () => {
  expect(activeChips(NO_FILTERS)).toEqual([]);
  expect(activeChips({ ...SETUPS.filters, coin: " eth " }).map((c) => c.text)).toEqual(["Setups", "Coin: ETH"]);
  expect(
    activeChips({ minStretch: "1.5", minScore: "8", label: "Moderate", minHalfLife: "3", maxHalfLife: "20", coin: "" }).map((c) => c.text),
  ).toEqual(["Stretch ≥ 1.5", "Score ≥ 8", "Moderate", "Days to half-close 3–20"]);
  expect(activeChips({ ...NO_FILTERS, maxHalfLife: "5" }).map((c) => c.text)).toEqual(["Days to half-close ≤ 5"]);
});

test("removing a chip clears only its filters", () => {
  const f = { ...SETUPS.filters, minScore: "9", minHalfLife: "3", maxHalfLife: "20", coin: "eth" };
  expect(removeChip(f, "setups")).toEqual({ ...f, minStretch: "", label: "" });
  expect(removeChip(f, "halfLife")).toEqual({ ...f, minHalfLife: "", maxHalfLife: "" });
  expect(removeChip(f, "coin")).toEqual({ ...f, coin: "" });
  expect(removeChip(f, "minScore")).toEqual({ ...f, minScore: "" });
});

test("the test statistic and raw p-value columns sort on their own values", () => {
  const first = (key: SortKey, dir: "asc" | "desc") => names(sortRows(pairs, { key, dir }))[0];
  expect(first("pValue", "asc")).toBe("DOGEUSDT/XRPUSDT");
  expect(first("pValue", "desc")).toBe("LTCUSDT/TRXUSDT");
  const withStat = pairs.map((p, i) => ({ ...p, stat: -i }));
  expect(names(sortRows(withStat, { key: "stat", dir: "asc" }))).toEqual(names([...pairs].reverse()));
});
