import { expect, test } from "bun:test";
import { dataDateAt } from "./day";

test("the data date is the latest fully closed daily candle", () => {
  expect(dataDateAt(new Date("2026-12-06T00:00:00Z"))).toBe("2026-12-05");
  expect(dataDateAt(new Date("2026-12-06T23:59:59Z"))).toBe("2026-12-05");
});
