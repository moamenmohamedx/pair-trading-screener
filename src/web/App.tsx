// The screener's state and wiring. What each part looks like lives in components/, the
// columns in columns.tsx, and every rule (filters, sorting, counts, keys, formats) in its own
// pure module.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Progress, Screen } from "../server/screen";
import { dataDateAt } from "../server/day";
import { DEFAULT_VISIBILITY } from "./columns";
import { ErrorBanner } from "./components/ErrorBanner";
import { FilterBar } from "./components/FilterBar";
import { PairTable } from "./components/PairTable";
import { SkippedPanel } from "./components/SkippedPanel";
import { FirstRun, LoadingRows, NoMatches, NoSetups } from "./components/States";
import { SummaryStrip } from "./components/SummaryStrip";
import { TopBar } from "./components/TopBar";
import { TooltipProvider } from "./components/ui/tooltip";
import { activeChips, filterRows, NO_FILTERS, pairId, SETUPS, setupsOn, sortRows, withSetups, type Filters, type Sort } from "./filter";
import { formatDate, formatPair, refreshFailedText } from "./format";
import { keyCommand, moveSelection } from "./keys";
import { rowCountText, screenCounts } from "./summary";

// The browser could not reach the app's own server (it stopped, or the connection dropped).
const NO_SERVER = "The app's server did not answer; check that it is still running.";

/** What failed as one plain sentence, the technical reason when the server gave one, and which request Retry repeats. */
type Failure = { during: "load" | "refresh"; text: string; detail?: string };

export function App() {
  const [screen, setScreen] = useState<Screen | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>(SETUPS.sort); // the server's order: |stretch|, largest first
  const [columnVisibility, setColumnVisibility] = useState(DEFAULT_VISIBILITY);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Enter on a row: until the detail view (Phase 3), a note says the pair is selected.
  const [opened, setOpened] = useState<{ id: string; note: string } | null>(null);
  const [skippedOpen, setSkippedOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // The server's refresh progress: non-null while a refresh runs, whichever page started it.
  const [progress, setProgress] = useState<Progress | null>(null);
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
    if ((latest?.createdAt ?? null) === from)
      setFailure({ during: "refresh", text: "The refresh started in another tab, or before a reload, did not finish." });
    setWatchedFrom(undefined);
  }

  // The last saved screen shows on load, so it survives a restart without a refresh, along
  // with the progress of a refresh already running (started before a reload, say).
  function load() {
    setLoading(true);
    setFailure(null);
    fetchLatest()
      .then(async (shown) => {
        setScreen(shown);
        const p = await loadProgress();
        setProgress(p);
        if (p !== null) setWatchedFrom(shown?.createdAt ?? null);
      })
      .catch(() => setFailure({ during: "load", text: `Could not load the last screen. ${NO_SERVER}` }))
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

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

  // Filters, sort, selection and scroll stay as they are, so the new screen replaces the old one in place.
  async function refresh() {
    setRefreshing(true);
    setFailure(null);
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
      else if (body.error) setFailure({ during: "refresh", text: refreshFailedText(body.error), detail: body.error });
      else setFailure({ during: "refresh", text: "The app's server answered with an error.", detail: `HTTP ${res.status}` });
    } catch {
      setProgress(null);
      setFailure({ during: "refresh", text: NO_SERVER });
    } finally {
      setRefreshing(false);
    }
  }

  const counts = useMemo(() => screen && screenCounts(screen), [screen]);
  const rows = useMemo(() => sortRows(filterRows(screen?.pairs ?? [], filters), sort), [screen, filters, sort]);

  function setSetups(on: boolean) {
    setFilters((f) => withSetups(f, on));
    if (on) setSort(SETUPS.sort);
  }

  // One listener for the screen's keys; it reads the latest state through this ref.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !screen) return;
    const target = e.target instanceof Element ? e.target : null;
    const command = keyCommand(e.key, {
      typing: !!target?.closest("input, textarea, select, [contenteditable='true']"),
      onControl: !!target?.closest("button, a, [role='button']"),
      inPanel: skippedOpen || !!target?.closest("[role='dialog'], [role='menu']"),
      searchHasText: filters.coin !== "",
    });
    if (!command) return;
    e.preventDefault();
    if (command === "up" || command === "down") {
      setSelectedId(moveSelection(rows.map(pairId), selectedId, command === "up" ? -1 : 1));
    } else if (command === "open") {
      const row = rows.find((p) => pairId(p) === selectedId);
      if (row) setOpened({ id: pairId(row), note: `${formatPair(row.symbolA, row.symbolB)} selected · its detail view arrives in Phase 3` });
    } else if (command === "focusSearch") {
      searchRef.current?.focus();
    } else if (command === "toggleSetups") {
      setSetups(!setupsOn(filters));
    } else if (command === "clearSearch") {
      setFilters((f) => ({ ...f, coin: "" }));
    }
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // A failed refresh keeps the last screen, and says so.
  const failed =
    failure &&
    (failure.during === "refresh" && screen ? `${failure.text} Showing your last screen from ${formatDate(screen.dataDate)}.` : failure.text);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-full min-w-0 flex-col">
        <TopBar
          screen={screen}
          counts={counts}
          stale={!!screen && screen.dataDate < dataDateAt(new Date())}
          busy={busy}
          progress={progress}
          onRefresh={refresh}
        />
        {failed && <ErrorBanner message={failed} detail={failure.detail} onRetry={failure.during === "load" ? load : refresh} />}
        {loading ? (
          <LoadingRows />
        ) : !screen || !counts ? (
          failure?.during !== "load" && <FirstRun busy={busy} progress={progress} onRun={refresh} />
        ) : (
          <>
            <SummaryStrip
              counts={counts}
              onSetups={() => setSetups(true)}
              onStrong={() => setFilters({ ...NO_FILTERS, label: "Strong" })}
              onAll={() => setFilters(NO_FILTERS)}
              onSkipped={() => setSkippedOpen(true)}
            />
            <FilterBar
              ref={searchRef}
              filters={filters}
              onChange={setFilters}
              onSetups={setSetups}
              rowCount={rowCountText(rows.length, counts)}
              note={opened?.id === selectedId ? opened.note : null}
              columnVisibility={columnVisibility}
              onColumnVisibility={setColumnVisibility}
            />
            <PairTable
              pairs={screen.pairs}
              rows={rows}
              sort={sort}
              onSort={setSort}
              columnVisibility={columnVisibility}
              selectedId={selectedId}
              onSelect={setSelectedId}
              empty={
                setupsOn(filters) && counts.setups === 0 ? (
                  <NoSetups strong={counts.strong} onOff={() => setSetups(false)} />
                ) : (
                  <NoMatches chips={activeChips(filters)} onChange={setFilters} />
                )
              }
            />
            <SkippedPanel skipped={screen.skipped} open={skippedOpen} onOpenChange={setSkippedOpen} />
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
