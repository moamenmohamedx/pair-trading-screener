import { expect, test } from "bun:test";
import { bybitClient } from "../server/bybit";
import {
  checkLines,
  formatCount,
  formatDate,
  formatFull,
  formatHalfLife,
  formatHedgeRatio,
  formatPair,
  formatPValue,
  formatStat,
  formatStretch,
  progressShare,
  progressText,
  refreshFailedText,
  stretchBar,
  stretchSentence,
} from "./format";

test("hedge ratios show 4 significant digits as ordinary numbers, never scientific notation", () => {
  expect(formatHedgeRatio(28_416_442.577)).toBe("28,420,000");
  expect(formatHedgeRatio(4.0391e-7)).toBe("0.0000004039");
  expect(formatHedgeRatio(0.08048661)).toBe("0.08049");
  expect(formatHedgeRatio(-1.51262584)).toBe("-1.513");
});

test("p-values show 4 decimals, never scientific notation", () => {
  expect(formatPValue(0.0319)).toBe("0.0319");
  expect(formatPValue(1)).toBe("1.0000");
  expect(formatPValue(0.00005)).toBe("0.0001");
  expect(formatPValue(2.4e-7)).toBe("<0.0001");
  expect(formatPValue(0)).toBe("<0.0001");
});

test("days to half-close show one decimal, or that the gap does not close", () => {
  expect(formatHalfLife(8.7414)).toBe("8.7 days");
  expect(formatHalfLife(null)).toBe("does not close");
  expect(formatHalfLife(9)).toBe("9 days");
  expect(formatHalfLife(9.04)).toBe("9 days");
  expect(formatHalfLife(1)).toBe("1 day");
});

test("hover values show every stored digit as an ordinary number, never scientific notation", () => {
  expect(formatFull(4.038803363274154e-7)).toBe("0.0000004038803363274154");
  expect(formatFull(-5.6255394554219444e-8)).toBe("-0.000000056255394554219444");
  expect(formatFull(2.4e-21)).toBe("0.0000000000000000000024");
  expect(formatFull(28416442.577)).toBe("28416442.577");
  expect(formatFull(-1.51262584123456)).toBe("-1.51262584123456");
  expect(formatFull(0)).toBe("0");
  for (const x of [4.038803363274154e-7, 1.7e-12, 0.1, 1 / 3]) expect(Number(formatFull(x))).toBe(x);
});

test("counts show thousands separators", () => {
  expect(formatCount(148_785)).toBe("148,785");
  expect(formatCount(0)).toBe("0");
});

test("refresh progress reads as a few plain words with counts", () => {
  expect(progressText({ stage: "listing" })).toBe("Listing coins");
  expect(progressText({ stage: "fetching", done: 212, total: 843 })).toBe("Fetching 212/843 coins");
  expect(progressText({ stage: "testing", done: 52_000, total: 148_785 })).toBe("Testing pairs 52,000/148,785");
  expect(progressText({ stage: "saving" })).toBe("Saving");
});

test("dates read as 5 Dec 2026, in UTC", () => {
  expect(formatDate("2026-12-05")).toBe("5 Dec 2026");
  expect(formatDate("2027-01-31")).toBe("31 Jan 2027");
  expect(formatDate("2026-09-01")).toBe("1 Sep 2026");
});

test("a pair shows base symbols only", () => {
  expect(formatPair("ETHUSDT", "BTCUSDT")).toBe("ETH / BTC");
  expect(formatPair("USDCUSDT", "1000PEPEUSDT")).toBe("USDC / 1000PEPE");
});

test("stretch is signed with two decimals, and its bar is clamped to the −4…+4 scale", () => {
  expect(formatStretch(2.4149)).toBe("+2.41");
  expect(formatStretch(-1.2)).toBe("\u22121.20");
  expect(formatStretch(0)).toBe("+0.00");
  expect(stretchBar(2)).toBe(0.5);
  expect(stretchBar(-1)).toBe(0.25);
  expect(stretchBar(-7.3)).toBe(1);
});

test("stretch reads in plain English, 'unusually' from the setup stretch on", () => {
  expect(stretchSentence({ symbolA: "ETHUSDT", symbolB: "BTCUSDT", stretch: 2.4 })).toBe("ETH is unusually expensive against BTC");
  expect(stretchSentence({ symbolA: "ETHUSDT", symbolB: "BTCUSDT", stretch: -2 })).toBe("ETH is unusually cheap against BTC");
  expect(stretchSentence({ symbolA: "ETHUSDT", symbolB: "BTCUSDT", stretch: -0.5 })).toBe("ETH is cheap against BTC");
});

test("test statistics show 3 decimals", () => {
  expect(formatStat(-3.45678)).toBe("-3.457");
});

test("a score's four checks list their points out of their maximum", () => {
  const lines = checkLines({ real: 4, held: 1, speed: 2, steady: 0, total: 7, label: "Moderate" });
  expect(lines.map((c) => `${c.name} ${c.points}/${c.max}`)).toEqual(["Real 4/4", "Held 1/2", "Speed 2/2", "Steady hedge 0/2"]);
  expect(lines.reduce((sum, c) => sum + c.max, 0)).toBe(10);
});

test("the progress bar fills with the share of coins fetched, then of pairs tested", () => {
  expect(progressShare({ stage: "fetching", done: 212, total: 848 })).toBe(0.25);
  expect(progressShare({ stage: "testing", done: 0, total: 0 })).toBe(0);
  expect(progressShare({ stage: "listing" })).toBeNull();
  expect(progressShare({ stage: "saving" })).toBeNull();
});

// The reasons come from the real Bybit client, answering through a fake fetch, so a change to
// how bybit.ts words them fails here rather than reaching the owner raw.
const bybitReason = async (answer: () => Response | Promise<Response>) => {
  const client = bybitClient((async () => answer()) as unknown as typeof fetch, { sleep: async () => {}, now: () => 0, minGapMs: 0 });
  const result = await client.universe();
  if (result.ok) throw new Error("expected a failure");
  return result.reason;
};

test("a failed refresh reads as one plain sentence for each way Bybit can fail", async () => {
  const unreachable = await bybitReason(() => {
    throw new TypeError("ECONNREFUSED: Unable to connect");
  });
  expect(refreshFailedText(unreachable)).toBe("Bybit did not answer.");
  expect(refreshFailedText(await bybitReason(() => new Response("", { status: 403 })))).toBe(
    "Bybit refused this computer: too many requests from this IP address, or the region is blocked.",
  );
  expect(refreshFailedText(await bybitReason(() => new Response("", { status: 429 })))).toBe(
    "Bybit kept asking the app to slow down, so the refresh stopped.",
  );
  expect(refreshFailedText(await bybitReason(() => new Response("", { status: 503 })))).toBe("Bybit had a server error.");
  expect(refreshFailedText(await bybitReason(() => new Response("", { status: 404 })))).toBe("Bybit turned down a request.");
  expect(refreshFailedText(await bybitReason(() => Response.json({ retCode: 10001, retMsg: "params error" })))).toBe(
    "Bybit turned down a request.",
  );
});

test("a refresh that fails after Bybit answered reads in plain English too", () => {
  expect(refreshFailedText("fewer than 2 coins have 180 daily closes up to 2026-12-05, so there is no pair to test")).toBe(
    "Too few coins have a full window of daily closes to test any pair.",
  );
  expect(refreshFailedText("worker exited unexpectedly")).toBe("The refresh stopped on an unexpected error.");
});
