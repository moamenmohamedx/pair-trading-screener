import { RefreshCw } from "lucide-react";
import type { Progress, Screen } from "../../server/screen";
import { cn } from "../cn";
import { formatCount, formatDate, progressShare, progressText } from "../format";
import type { ScreenCounts } from "../summary";
import { Button } from "./ui/button";

/** Product name, what the screen covers and how fresh it is, and Refresh. */
export function TopBar({
  screen,
  counts,
  stale,
  busy,
  progress,
  onRefresh,
}: {
  screen: Screen | null;
  counts: ScreenCounts | null;
  stale: boolean;
  /** A refresh is running, started here or elsewhere. */
  busy: boolean;
  /** How far it has got, once the server says. */
  progress: Progress | null;
  onRefresh: () => void;
}) {
  const share = progress && progressShare(progress);
  return (
    <header className="relative grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-border bg-surface px-4">
      <h1 className="text-base font-semibold tracking-tight">Pair Screener</h1>
      <p className="num text-xs text-text-muted">
        {screen && counts ? (
          <>
            {formatCount(screen.universe.length)} coins · {formatCount(counts.tested)} pairs tested ·{" "}
            {formatCount(counts.cointegrated)} cointegrated · {screen.lookback} days ·{" "}
            <span className={cn(stale ? "text-warn" : "text-text")}>
              closes to {formatDate(screen.dataDate)}
              {stale && " · stale"}
            </span>
          </>
        ) : (
          "No screen yet"
        )}
      </p>
      <div className="flex items-center justify-end" aria-live="polite">
        <Button onClick={onRefresh} disabled={busy} className="num">
          <RefreshCw size={14} aria-hidden />
          {progress ? `${progressText(progress)}…` : busy ? "Refreshing…" : "Refresh"}
        </Button>
      </div>
      {/* Real progress along the bottom edge: the share of coins fetched, then of pairs tested. */}
      {share !== null && (
        <span aria-hidden className="absolute -bottom-px left-0 h-0.5 bg-accent motion-state" style={{ width: `${share * 100}%` }} />
      )}
    </header>
  );
}
