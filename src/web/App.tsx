import { useEffect, useState } from "react";
import type { PairRow, Screen } from "../server/screen";
import { filterRows } from "./filter";
import { formatHedgeRatio } from "./format";

// Every column, named once with the PRD's plain-English words and a one-line hover hint
// written for someone who is not a statistician. `full` is the stored value shown on hover.
const COLUMNS: { label: string; hint: string; show: (p: PairRow) => string; full?: (p: PairRow) => string }[] = [
  {
    label: "Pair",
    hint: "Coin A and coin B. The gap between them is A minus the hedge ratio times B.",
    show: (p) => `${p.symbolA} / ${p.symbolB}`,
  },
  {
    label: "Stretch",
    hint: "How far apart the pair is right now compared with its normal gap. 2 or more (either sign) means unusually far.",
    show: (p) => signed(p.stretch.toFixed(2)),
    full: (p) => String(p.stretch),
  },
  {
    label: "Hedge ratio",
    hint: "For every 1 coin of A, about this many coins of B.",
    show: (p) => formatHedgeRatio(p.beta),
    full: (p) => String(p.beta),
  },
  {
    label: "Cointegrated",
    hint: "Yes if the pair has a real long-run link, with less than a 5% chance this is luck (one pair tested alone).",
    show: (p) => (p.cointegrated ? "Yes" : "No"),
    full: (p) => `p-value ${p.pValue}`,
  },
  {
    label: "Test statistic",
    hint: "How strongly the data says the gap keeps coming back: more negative is stronger evidence.",
    show: (p) => p.stat.toFixed(2),
    full: (p) => String(p.stat),
  },
];

// The browser could not reach the app's own server (it stopped, or the connection dropped).
const NO_SERVER = "the app's server did not answer. Is it still running?";
const signed = (s: string) => (s.startsWith("-") ? s : `+${s}`);
const cell = { padding: "0.3rem 0.6rem", borderBottom: "1px solid #ddd", whiteSpace: "nowrap" } as const;

export function App() {
  const [screen, setScreen] = useState<Screen | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [minStretch, setMinStretch] = useState("");
  const [coin, setCoin] = useState("");

  // The last saved screen shows on load, so it survives a restart without a refresh.
  useEffect(() => {
    fetch("/api/screen/latest")
      .then((res) => res.json() as Promise<{ screen: Screen | null }>)
      .then((body) => setScreen(body.screen))
      .catch(() => setError(`Could not load the last screen: ${NO_SERVER}`))
      .finally(() => setLoading(false));
  }, []);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/screen/refresh", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { screen?: Screen; error?: string };
      if (res.ok && body.screen) setScreen(body.screen);
      else setError(`Refresh failed: ${body.error ?? `the app's server answered ${res.status}`}.`);
    } catch {
      setError(`Refresh failed: ${NO_SERVER}`);
    } finally {
      setRefreshing(false);
    }
  }

  const rows = filterRows(screen?.pairs ?? [], minStretch, coin);

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 1240, margin: "1.5rem auto", padding: "0 1rem" }}>
      <h1 style={{ marginBottom: "0.5rem" }}>Pair Screener</h1>
      <p style={{ marginTop: 0 }}>
        <button type="button" onClick={refresh} disabled={refreshing}>
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </p>
      {error && (
        <p role="alert" style={{ color: "#b00020" }}>
          {error}
          {screen && ` Still showing the screen dated ${screen.dataDate}.`}
        </p>
      )}

      {loading ? (
        <p>Loading the last screen…</p>
      ) : !screen ? (
        <p>No screen yet. Click Refresh to screen every pair of the top 20 Bybit USDT perpetuals.</p>
      ) : (
        <>
          <p>
            Data date: <strong>{screen.dataDate}</strong> (latest daily close, UTC) · Lookback: {screen.lookback} daily
            closes · {screen.universe.length} coins, {screen.pairs.length} pairs
          </p>
          <p>
            Skipped:{" "}
            {screen.skipped.length === 0
              ? "none"
              : screen.skipped.map((s) => `${s.symbol} (${s.reason})`).join("; ")}
          </p>

          <p style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
            <label>
              Minimum stretch{" "}
              <input
                type="number"
                min={0}
                step={0.5}
                value={minStretch}
                onChange={(e) => setMinStretch(e.target.value)}
                style={{ width: "5rem" }}
              />
            </label>
            <label>
              Coin <input type="search" value={coin} onChange={(e) => setCoin(e.target.value)} placeholder="e.g. BTC" />
            </label>
            <span>
              Showing {rows.length} of {screen.pairs.length} pairs
            </span>
          </p>

          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", minWidth: 760 }}>
              <thead>
                <tr>
                  {COLUMNS.map((c) => (
                    <th key={c.label} title={c.hint} scope="col" style={{ ...cell, textAlign: "left" }}>
                      {c.label}{" "}
                      <span aria-label={c.hint} style={{ color: "#666", cursor: "help" }}>
                        ?
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={`${p.symbolA}/${p.symbolB}`}>
                    {COLUMNS.map((c) => (
                      <td key={c.label} title={c.full?.(p)} style={cell}>
                        {c.show(p)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
