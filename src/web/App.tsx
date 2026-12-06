import { useEffect, useState } from "react";
import type { PairRow, Progress, Screen } from "../server/screen";
import { LABELS } from "../stats/score";
import { filterRows, NO_FILTERS, SETUPS, sortRows, type Filters, type Sort, type SortKey } from "./filter";
import { formatCount, formatFull, formatHalfLife, formatHedgeRatio, formatPValue, progressText } from "./format";

// Every column, named once with the PRD's plain-English words and a one-line hover hint
// written for someone who is not a statistician. `full` is the stored value shown on hover;
// `sort` is the column a click on its header sorts by.
const COLUMNS: { label: string; hint: string; sort: SortKey; show: (p: PairRow) => string; full?: (p: PairRow) => string }[] = [
  {
    label: "Pair",
    hint: "Coin A and coin B. The gap between them is A minus the hedge ratio times B.",
    sort: "pair",
    show: (p) => `${p.symbolA} / ${p.symbolB}`,
  },
  {
    label: "Stretch",
    hint: "How far apart the pair is right now compared with its normal gap. 2 or more (either sign) means unusually far.",
    sort: "stretch",
    show: (p) => signed(p.stretch.toFixed(2)),
    full: (p) => formatFull(p.stretch),
  },
  {
    label: "Relationship score",
    hint: "0 to 10: how real, lasting and useful the link between the two coins is. The next four columns add up to it.",
    sort: "score",
    show: (p) => `${p.score.total}/10`,
  },
  {
    label: "Label",
    hint: "Strong (8 or more, and the link is real), Moderate (worth watching) or Weak (probably chance).",
    sort: "label",
    show: (p) => p.score.label,
  },
  {
    label: "Real?",
    hint: "0 to 4: 4 if the link still holds after allowing for every pair tested, 2 if it holds only for this pair alone, 0 if it looks like luck.",
    sort: "real",
    show: (p) => `${p.score.real}/4`,
    full: (p) => `p-value ${formatFull(p.pValue)}, adjusted ${formatFull(p.pAdjusted)}`,
  },
  {
    label: "Held?",
    hint: "0 to 2: one point for each half of the window in which the link held on its own.",
    sort: "held",
    show: (p) => `${p.score.held}/2`,
    full: (p) => `first half p-value ${formatFull(p.halves[0].pValue)}, second half ${formatFull(p.halves[1].pValue)}`,
  },
  {
    label: "Speed",
    hint: "0 to 2: 2 if the gap usually closes halfway in 3 to 20 days, 1 if in 1 to 30 days, 0 if slower or never.",
    sort: "speed",
    show: (p) => `${p.score.speed}/2`,
  },
  {
    label: "Steady hedge?",
    hint: "0 to 2: one point for each half of the window whose hedge ratio stayed within 25% of the whole window's.",
    sort: "steady",
    show: (p) => `${p.score.steady}/2`,
    full: (p) => `first half ${formatFull(p.halves[0].beta)}, second half ${formatFull(p.halves[1].beta)}, whole window ${formatFull(p.beta)}`,
  },
  {
    label: "Adjusted p-value",
    hint: "The chance the link is luck, after allowing for every pair tested. Below 0.05 counts as real.",
    sort: "pAdjusted",
    show: (p) => formatPValue(p.pAdjusted),
    full: (p) => formatFull(p.pAdjusted),
  },
  {
    label: "Days to half-close",
    hint: "The usual number of days for the gap to close halfway.",
    sort: "halfLife",
    show: (p) => formatHalfLife(p.halfLife),
    full: (p) => (p.halfLife === null ? "the gap does not tend to close" : formatFull(p.halfLife)),
  },
  {
    label: "Hedge ratio",
    hint: "For every 1 coin of A, about this many coins of B.",
    sort: "beta",
    show: (p) => formatHedgeRatio(p.beta),
    full: (p) => formatFull(p.beta),
  },
];

// The browser could not reach the app's own server (it stopped, or the connection dropped).
const NO_SERVER = "the app's server did not answer. Is it still running?";
const signed = (s: string) => (s.startsWith("-") ? s : `+${s}`);
const cell = { padding: "0.3rem 0.4rem", borderBottom: "1px solid #ddd", whiteSpace: "nowrap" } as const;
// Headers wrap onto two lines so all eleven columns fit at 1280 px; the values never wrap.
const header = { ...cell, textAlign: "left", verticalAlign: "bottom", whiteSpace: "normal" } as const;
const narrow = { width: "4.5rem" } as const;
const headerButton = { font: "inherit", fontWeight: "bold", background: "none", border: "none", padding: 0, cursor: "pointer" } as const;

export function App() {
  const [screen, setScreen] = useState<Screen | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // The server's refresh progress: non-null while a refresh runs, whichever page started it.
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>(SETUPS.sort); // the server's order: |stretch|, largest first

  // The createdAt of the screen on show when this page began watching a refresh it did not start
  // (another tab's, or one running before a reload); null with no screen yet, undefined when
  // it is not watching one.
  const [watchedFrom, setWatchedFrom] = useState<string | null | undefined>(undefined);

  const fetchLatest = () =>
    fetch("/api/screen/latest")
      .then((res) => res.json() as Promise<{ screen: Screen | null }>)
      .then((body) => body.screen);
  const loadProgress = () =>
    fetch("/api/screen/refresh")
      .then((res) => res.json() as Promise<{ progress: Progress | null }>)
      .then((body) => body.progress);

  // A refresh this page watched has ended: show what it saved. The server keeps no failure
  // reason, so a refresh that saved nothing can only be reported as not finished.
  async function endWatch(from: string | null) {
    const latest = await fetchLatest();
    setScreen(latest);
    if ((latest?.createdAt ?? null) === from) setError("Refresh failed: the refresh started in another tab, or before a reload, did not finish.");
    setWatchedFrom(undefined);
  }

  // The last saved screen shows on load, so it survives a restart without a refresh, along
  // with the progress of a refresh already running (started before a reload, say).
  useEffect(() => {
    fetchLatest()
      .then(async (shown) => {
        setScreen(shown);
        const p = await loadProgress();
        setProgress(p);
        if (p !== null) setWatchedFrom(shown?.createdAt ?? null);
      })
      .catch(() => setError(`Could not load the last screen: ${NO_SERVER}`))
      .finally(() => setLoading(false));
  }, []);

  // While a refresh runs, ask for its progress every second; the current screen stays on the
  // page until the new one is saved. This page's own refresh ends with its POST's answer; one
  // it is watching ends when the server says no refresh is running.
  const busy = refreshing || progress !== null;
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => {
      loadProgress()
        .then((p) => {
          setProgress(p);
          if (p === null && watchedFrom !== undefined) return endWatch(watchedFrom);
        })
        .catch(() => {}); // a missed poll is retried a second later
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, watchedFrom]);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/screen/refresh", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { screen?: Screen; error?: string };
      if (res.status === 409) {
        // Another tab's refresh is running: watch it instead.
        const from = screen?.createdAt ?? null;
        const p = await loadProgress();
        setProgress(p);
        if (p === null) await endWatch(from);
        else setWatchedFrom(from);
        return;
      }
      setProgress(null);
      if (res.ok && body.screen) setScreen(body.screen);
      else setError(`Refresh failed: ${body.error ?? `the app's server answered ${res.status}`}.`);
    } catch {
      setProgress(null);
      setError(`Refresh failed: ${NO_SERVER}`);
    } finally {
      setRefreshing(false);
    }
  }

  const rows = sortRows(filterRows(screen?.pairs ?? [], filters), sort);
  const setFilter = (key: keyof Filters) => (e: { target: { value: string } }) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));
  const sortBy = (key: SortKey) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === "desc" ? "asc" : "desc" }));

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", margin: "1.5rem 1rem" }}>
      <h1 style={{ marginBottom: "0.5rem" }}>Pair Screener</h1>
      <p style={{ marginTop: 0 }}>
        <button type="button" onClick={refresh} disabled={busy}>
          {progress ? `${progressText(progress)}…` : refreshing ? "Refreshing…" : "Refresh"}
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
        <p>No screen yet. Click Refresh to screen every pair of every Bybit USDT perpetual with 180 days of closes.</p>
      ) : (
        <>
          <p>
            Data date: <strong>{screen.dataDate}</strong> (latest daily close, UTC) · Lookback: {screen.lookback} daily
            closes · {formatCount(screen.universe.length)} coins · {formatCount(screen.pairsTested)} pairs tested ·{" "}
            {formatCount(screen.pairs.length)} cointegrated
          </p>
          {screen.skipped.length === 0 ? (
            <p>Skipped: none</p>
          ) : (
            <details>
              <summary>Skipped {formatCount(screen.skipped.length)} coins</summary>
              <ul>
                {screen.skipped.map((s) => (
                  <li key={s.symbol}>
                    {s.symbol}: {s.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <p style={{ display: "flex", gap: "1rem 1.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              onClick={() => {
                setFilters(SETUPS.filters);
                setSort(SETUPS.sort);
              }}
              title="Strong pairs stretched 2 or more either way, most stretched first."
            >
              Setups
            </button>
            <button type="button" onClick={() => setFilters(NO_FILTERS)}>
              Clear
            </button>
            <label>
              Minimum stretch{" "}
              <input type="number" min={0} step={0.5} value={filters.minStretch} onChange={setFilter("minStretch")} style={narrow} />
            </label>
            <label>
              Minimum score{" "}
              <input type="number" min={0} max={10} step={1} value={filters.minScore} onChange={setFilter("minScore")} style={narrow} />
            </label>
            <label>
              Label{" "}
              <select value={filters.label} onChange={setFilter("label")}>
                <option value="">Any</option>
                {LABELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Days to half-close from{" "}
              <input type="number" min={0} value={filters.minHalfLife} onChange={setFilter("minHalfLife")} style={narrow} />
            </label>
            <label>
              to <input type="number" min={0} value={filters.maxHalfLife} onChange={setFilter("maxHalfLife")} style={narrow} />
            </label>
            <label>
              Coin <input type="search" value={filters.coin} onChange={setFilter("coin")} placeholder="e.g. BTC" />
            </label>
            <span>
              Showing {formatCount(rows.length)} of {formatCount(screen.pairs.length)} cointegrated pairs
            </span>
          </p>

          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {COLUMNS.map((c) => {
                    const sorted = sort.key === c.sort ? sort.dir : null;
                    return (
                      <th
                        key={c.label}
                        title={c.hint}
                        scope="col"
                        aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
                        style={header}
                      >
                        <button type="button" onClick={() => sortBy(c.sort)} style={headerButton}>
                          {c.label} {sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : ""}
                        </button>{" "}
                        <span aria-label={c.hint} style={{ color: "#666", cursor: "help" }}>
                          ?
                        </span>
                      </th>
                    );
                  })}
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
