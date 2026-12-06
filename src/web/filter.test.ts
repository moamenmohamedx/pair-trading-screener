import { expect, test } from "bun:test";
import type { PairRow } from "../server/screen";
import { filterRows } from "./filter";

const row = (symbolA: string, symbolB: string, stretch: number): PairRow => ({
  symbolA,
  symbolB,
  stretch,
  alpha: 0,
  beta: 1,
  stat: -2,
  pValue: 0.5,
  cointegrated: false,
  usedLag: 0,
});
// As the server sends them: largest |stretch| first.
const pairs = [row("BTCUSDT", "ETHUSDT", -3.1), row("ADAUSDT", "SOLUSDT", 2.4), row("ETHUSDT", "XRPUSDT", 1.2)];
const names = (rows: PairRow[]) => rows.map((p) => `${p.symbolA}/${p.symbolB}`);

test("no filter shows every pair in the server's order", () => {
  expect(filterRows(pairs, "", "")).toEqual(pairs);
});

test("minimum stretch compares |stretch|, so a negative stretch passes on its size", () => {
  expect(names(filterRows(pairs, "2", ""))).toEqual(["BTCUSDT/ETHUSDT", "ADAUSDT/SOLUSDT"]);
  expect(names(filterRows(pairs, "3", ""))).toEqual(["BTCUSDT/ETHUSDT"]);
});

test("coin search matches either symbol, ignoring case and spaces", () => {
  expect(names(filterRows(pairs, "", " eth "))).toEqual(["BTCUSDT/ETHUSDT", "ETHUSDT/XRPUSDT"]);
  expect(names(filterRows(pairs, "", "xrp"))).toEqual(["ETHUSDT/XRPUSDT"]);
  expect(names(filterRows(pairs, "2", "eth"))).toEqual(["BTCUSDT/ETHUSDT"]);
});
